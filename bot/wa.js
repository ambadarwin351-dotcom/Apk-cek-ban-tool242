'use strict';
/* wa.js — session WhatsApp unique (Baileys 2026) pour l'envoi des codes dentsu_cek.
 *
 * Un seul numéro WhatsApp est jumelé à la fois : /reqpair <numéro> remplace le
 * numéro précédent (l'ancienne session est fermée et son dossier auth effacé).
 *
 * Le numéro jumelé sert UNIQUEMENT à envoyer les codes de vérification demandés
 * par l'application (un message par demande, avec un délai mini entre deux envois).
 * Aucun message entrant n'est traité, aucune discussion n'est ouverte.
 */
const fs = require('node:fs');
const path = require('node:path');
const pino = require('pino');

const MIN_SEND_GAP_MS = 1800;        // délai mini entre deux envois (anti-spam / anti-ban)
const MAX_SENDS_PER_HOUR = 20;       // plafond horaire global (le bot n'est pas un bulk sender)
const PAIRING_ABANDON_MS = 3 * 60 * 1000;
const PAIRING_WATCHDOG_MS = 45 * 1000;
const PAIRING_FINALIZE_MS = 45 * 1000;   // après acceptation du code (515) : temps pour finaliser

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function loadBaileys() {
  return require('@whiskeysockets/baileys');
}

// Le paquet n'exporte pas toujours `Browsers` : on retombe sur la même valeur
// que `Browsers.ubuntu('Chrome')` (nom, version, système).
function browserOf(B) {
  try {
    if (B && B.Browsers && typeof B.Browsers.ubuntu === 'function') return B.Browsers.ubuntu('Chrome');
  } catch (e) {}
  return ['Ubuntu', 'Chrome', '22.04.4'];
}

function codeMessage(code) {
  return '🔐 *dentsu_cek* — vérification\n\n' +
    'Ton code : *' + code + '*\n\n' +
    '⏱ Valable 5 minutes.\n' +
    '🔒 Ne le partage avec personne.';
}

class WhatsAppService {
  constructor({ authDir, log, notify } = {}) {
    this.authDir = authDir || path.join(__dirname, 'auth');
    this.log = log || (() => {});
    this.notify = notify || (() => {});
    this.sock = null;
    this.status = 'disconnected';   // disconnected | connecting | pairing | connected
    this.me = null;                 // { id, phone }
    this.connectedAt = 0;
    this.pairing = null;            // { phone, code, startedAt, timers: [] }
    this.reconnectTimer = null;
    this.reconnectAttempts = 0;
    this.manualStop = false;
    this.sendChain = Promise.resolve();
    this.lastSendAt = 0;
    this.sendTimes = [];
  }

  /* ------------------------------ état ------------------------------ */
  statusInfo() {
    return {
      status: this.status,
      connected: this.status === 'connected',
      phone: this.me ? this.me.phone : null,
      connectedAt: this.connectedAt || null,
      pairing: this.pairing ? { phone: this.pairing.phone, hasCode: !!this.pairing.code } : null,
    };
  }

  _log(msg) {
    // Jamais de code, de jeton ni de secret dans les logs.
    this.log('[wa] ' + msg);
  }

  /* ------------------------------ auth ------------------------------ */
  wipeAuth() {
    // Efface la session WhatsApp mais garde tg-links.json (numéro → discussion Telegram)
    // et broadcasts.json (messages envoyés depuis l'app).
    try {
      fs.mkdirSync(this.authDir, { recursive: true });
      for (const name of fs.readdirSync(this.authDir)) {
        if (name === 'tg-links.json' || name === 'broadcasts.json') continue;
        try { fs.rmSync(path.join(this.authDir, name), { recursive: true, force: true }); } catch (e) {}
      }
    } catch (e) {}
  }

  hasSession() {
    return fs.existsSync(path.join(this.authDir, 'creds.json'));
  }

  _clearReconnect() {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
  }

  _clearPairingTimers() {
    if (this.pairing && this.pairing.timers) this.pairing.timers.forEach(clearTimeout);
  }

  _retireCurrent() {
    const old = this.sock;
    this.sock = null;
    this.me = null;
    this.connectedAt = 0;
    if (old) {
      try { old.__retired = true; } catch (e) {}
      try { old.end(undefined); } catch (e) {}
    }
  }

  /* --------------------------- démarrage ---------------------------- */
  /** Au démarrage du bot : reprend la session WhatsApp enregistrée sur le disque, s'il y en a une. */
  async resume() {
    if (!this.hasSession()) {
      this._log('aucune session WhatsApp enregistrée — en attente de /reqpair');
      return;
    }
    this._log('session trouvée sur le disque, connexion…');
    try {
      await this._connect({ pairingPhone: null });
    } catch (e) {
      this._log('connexion impossible : ' + (e && e.message ? e.message : 'erreur'));
      this._scheduleReconnect();
    }
  }

  /* ---------------------------- jumelage ---------------------------- */
  /**
   * Jumelle un numéro (remplace le précédent). Renvoie tout de suite { ok: true } :
   * le code de jumelage est envoyé à l'admin via le bot Telegram dès que WhatsApp le fournit.
   */
  async pair(rawPhone) {
    if (this.pairing) this.cancelPairing('remplacé par une nouvelle demande');
    this._clearReconnect();
    this.manualStop = false;
    this._retireCurrent();
    this.wipeAuth();
    this.reconnectAttempts = 0;
    try {
      await this._connect({ pairingPhone: rawPhone });
      return { ok: true };
    } catch (e) {
      this.status = 'disconnected';
      return { ok: false, error: (e && e.message) || 'pair_failed' };
    }
  }

  cancelPairing(reason) {
    if (!this.pairing) return false;
    const p = this.pairing;
    this.pairing = null;
    if (p.timers) p.timers.forEach(clearTimeout);
    this._log('jumelage annulé (' + (reason || 'demande admin') + ')');
    this._retireCurrent();
    this.wipeAuth();
    this.status = 'disconnected';
    return true;
  }

  /** Déconnecte le numéro en cours (et efface sa session). */
  async logout() {
    this._clearReconnect();
    this.manualStop = true;
    if (this.pairing) this.cancelPairing('logout');
    const sock = this.sock;
    this._retireCurrent();
    if (sock) {
      try { await sock.logout(); } catch (e) {}
    }
    this.wipeAuth();
    this.status = 'disconnected';
    return true;
  }

  /* --------------------------- connexion ---------------------------- */
  async _connect({ pairingPhone, reusePairing }) {
    const B = loadBaileys();
    const { makeWASocket, useMultiFileAuthState, fetchLatestBaileysVersion } = B;
    const logger = pino({ level: 'silent' });

    try { fs.mkdirSync(this.authDir, { recursive: true }); } catch (e) {}
    const { state: authState, saveCreds } = await useMultiFileAuthState(this.authDir);

    // Version WhatsApp Web la plus récente (indispensable pour un nouveau jumelage).
    let version;
    try {
      if (typeof fetchLatestBaileysVersion === 'function') {
        const v = await fetchLatestBaileysVersion();
        if (v && Array.isArray(v.version)) version = v.version;
      }
    } catch (e) {
      this._log('version WhatsApp non récupérée, version du paquet utilisée');
    }

    const sock = makeWASocket({
      version,
      logger,
      printQRInTerminal: false,
      auth: authState,
      browser: browserOf(B),
      syncFullHistory: false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
    });

    this.sock = sock;
    this.status = pairingPhone ? 'pairing' : 'connecting';

    if (pairingPhone) {
      // reusePairing : le code a déjà été accepté sur le téléphone (fermeture 515), on rouvre
      // simplement la connexion pour finaliser sans redemander de code.
      const reuse = !!(reusePairing && this.pairing && this.pairing.phone === pairingPhone);
      let pairing;
      if (reuse) {
        pairing = this.pairing;
        this._clearPairingTimers();
        pairing.timers = [];
        pairing.requested = true;
      } else {
        pairing = { phone: pairingPhone, code: null, startedAt: Date.now(), timers: [], requested: false, done: false };
        this.pairing = pairing;
      }

      // Abandon automatique : si le téléphone n'est pas lié au bout de 3 minutes, on ferme.
      pairing.timers.push(setTimeout(() => {
        if (this.pairing !== pairing || pairing.done) return;
        this._log('jumelage non abouti : socket fermé');
        this.cancelPairing('délai dépassé');
        this.notify('⌛ Jumelage abandonné (3 min sans confirmation). Relance /reqpair ' + pairingPhone + '.');
      }, PAIRING_ABANDON_MS));

      if (reuse) {
        // Code accepté : on laisse à WhatsApp le temps de finaliser l’ouverture.
        pairing.timers.push(setTimeout(() => {
          if (this.pairing !== pairing || pairing.done) return;
          this._log('jumelage non finalisé après acceptation du code');
          this.cancelPairing('non finalisé');
          this.notify('⚠️ WhatsApp n’a pas finalisé le jumelage. Relance /reqpair ' + pairingPhone + '.');
        }, PAIRING_FINALIZE_MS));
      } else {
        // Sans signal QR de WhatsApp, inutile d'insister.
        pairing.timers.push(setTimeout(() => {
          if (this.pairing !== pairing || pairing.done || pairing.requested) return;
          this._log('WhatsApp n’a pas démarré le jumelage à temps');
          this.cancelPairing('WhatsApp muet');
          this.notify('⚠️ WhatsApp n’a pas répondu à temps. Vérifie la connexion Railway puis relance /reqpair ' + pairingPhone + '.');
        }, PAIRING_WATCHDOG_MS));
      }
    }

    sock.ev.on('creds.update', () => {
      Promise.resolve().then(() => saveCreds()).catch(() => {});
    });

    sock.ev.on('connection.update', (update) => {
      if (this.sock !== sock) return;   // ancien socket ignoré
      const { connection, lastDisconnect, qr } = update || {};
      if (qr) this._onQr(sock);
      if (connection === 'open') this._onOpen(sock);
      else if (connection === 'close') this._onClose(sock, lastDisconnect);
    });

    return sock;
  }

  _onQr(sock) {
    const pairing = this.pairing;
    if (!pairing || this.sock !== sock || pairing.requested || pairing.done) return;
    pairing.requested = true;
    this._requestPairingCode(sock, pairing);
  }

  async _requestPairingCode(sock, pairing) {
    let lastError = null;
    for (let attempt = 1; attempt <= 4; attempt += 1) {
      if (this.sock !== sock || this.pairing !== pairing || pairing.done) return;
      try {
        const code = await sock.requestPairingCode(pairing.phone);
        if (this.sock !== sock || this.pairing !== pairing || pairing.done) return;
        const formatted = String(code || '').match(/.{1,4}/g)?.join('-') || String(code || '');
        pairing.code = formatted;
        this._log('code de jumelage généré pour +' + pairing.phone);
        this.notify(
          '🔗 *Jumelage WhatsApp* — +' + pairing.phone + '\n\n' +
          'Code : *' + formatted + '*\n\n' +
          'Sur le téléphone : WhatsApp → ⋮ / Réglages → *Appareils liés* → *Lier un appareil* → *Lier avec le numéro de téléphone*, puis saisis ce code.\n' +
          '⏱ Code valable environ 1 minute. Un seul numéro est lié à la fois.',
        );
        return;
      } catch (e) {
        lastError = e;
        const text = String(e && e.message ? e.message : e);
        this._log('demande de code échouée (essai ' + attempt + '/4) : ' + text.slice(0, 120));
        if (/custom pairing code must be|not-authorized|forbidden|malformed/i.test(text)) break;
        await sleep(1500 * attempt);
      }
    }
    if (this.pairing !== pairing || pairing.done || this.sock !== sock) return;
    const reason = String(lastError && lastError.message ? lastError.message : '');
    const friendly = /connection closed|connection failure|timed out|timeout/i.test(reason)
      ? 'WhatsApp a fermé la connexion avant de donner le code.'
      : (reason ? reason.slice(0, 160) : 'code non généré');
    this.cancelPairing('échec de génération du code');
    this.notify('❌ Jumelage impossible : ' + friendly + '\nRelance /reqpair ' + pairing.phone + '.');
  }

  _onOpen(sock) {
    const user = sock.user || {};
    const id = String(user.id || '');
    const phone = id.split(':')[0].split('@')[0];
    this.status = 'connected';
    this.me = { id, phone };
    this.connectedAt = Date.now();
    this.reconnectAttempts = 0;
    this._log('WhatsApp connecté (+' + phone + ')');
    if (this.pairing) {
      const p = this.pairing;
      p.done = true;
      if (p.timers) p.timers.forEach(clearTimeout);
      this.pairing = null;
      this.notify('✅ WhatsApp connecté : +' + phone + '\n\nLes codes de vérification de dentsu_cek partent maintenant depuis ce numéro.');
    } else {
      this.notify('✅ WhatsApp reconnecté : +' + phone);
    }
  }

  _onClose(sock, lastDisconnect) {
    if (this.sock !== sock) return;
    const statusCode = lastDisconnect && lastDisconnect.error && lastDisconnect.error.output
      ? lastDisconnect.error.output.statusCode : 0;
    const wasConnected = this.status === 'connected';
    this.sock = null;
    this.me = null;
    this.connectedAt = 0;
    this.status = 'disconnected';

    if (this.pairing) {
      const p = this.pairing;

      // Code 515 (restartRequired) ou 428 (connectionClosed) : WhatsApp a accepté le code saisi
      // sur le téléphone et demande de rouvrir la connexion avec les identifiants enregistrés.
      // Ce n'est pas un échec : on reconnecte pour finaliser (sans effacer la session).
      if ((statusCode === 515 || statusCode === 428) && this.hasSession()) {
        this._clearPairingTimers();
        this._clearReconnect();
        this.reconnectAttempts = 0;
        this.status = 'pairing';
        this._log('code accepté par WhatsApp (fermeture ' + statusCode + ') — reconnexion pour finaliser le jumelage');
        this.reconnectTimer = setTimeout(async () => {
          this.reconnectTimer = null;
          if (this.manualStop || this.sock || this.pairing !== p) return;
          try {
            await this._connect({ pairingPhone: p.phone, reusePairing: true });
          } catch (e) {
            this._log('finalisation du jumelage impossible : ' + (e && e.message ? e.message : 'erreur'));
            if (this.pairing === p) {
              this.cancelPairing('finalisation impossible');
              this.notify('❌ Jumelage non finalisé. Relance /reqpair ' + p.phone + '.');
            }
          }
        }, 1500);
        return;
      }

      // Le socket est tombé pendant le jumelage (vrai échec).
      this._clearPairingTimers();
      this.pairing = null;
      this._log('connexion fermée pendant le jumelage (code ' + (statusCode || '?') + ')');
      this.wipeAuth();
      if (!p.done) {
        this.notify('❌ Jumelage interrompu (connexion fermée' + (statusCode ? ', code ' + statusCode : '') + '). Relance /reqpair ' + p.phone + '.');
      }
      return;
    }

    if (statusCode === 401 || statusCode === 403) {   // loggedOut / forbidden
      this._log('session fermée par WhatsApp (code ' + statusCode + ') — session effacée');
      this.wipeAuth();
      this.notify('⚠️ WhatsApp a déconnecté le numéro (code ' + statusCode + '). Connecte un nouveau numéro avec /reqpair <numéro>.');
      return;
    }

    if (this.manualStop) return;
    this._log('connexion fermée (code ' + (statusCode || '?') + ') — reconnexion…');
    if (wasConnected && this.hasSession()) this._scheduleReconnect();
    else if (this.hasSession()) this._scheduleReconnect();
  }

  _scheduleReconnect() {
    this._clearReconnect();
    this.reconnectAttempts += 1;
    const delay = Math.min(30000, 2000 * Math.pow(2, Math.min(4, this.reconnectAttempts - 1)));
    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;
      if (this.manualStop || this.sock || this.pairing) return;
      if (!this.hasSession()) return;
      try {
        await this._connect({ pairingPhone: null });
      } catch (e) {
        this._log('reconnexion impossible : ' + (e && e.message ? e.message : 'erreur'));
        this._scheduleReconnect();
      }
    }, delay);
  }

  /* ----------------------------- envoi ------------------------------ */
  async _throttle() {
    this.sendChain = this.sendChain.then(async () => {
      const now = Date.now();
      const gap = this.lastSendAt + MIN_SEND_GAP_MS - now;
      if (gap > 0) await sleep(gap);
      this.lastSendAt = Date.now();
    });
    return this.sendChain;
  }

  _hourCapReached() {
    const now = Date.now();
    this.sendTimes = this.sendTimes.filter((t) => now - t < 60 * 60 * 1000);
    return this.sendTimes.length >= MAX_SENDS_PER_HOUR;
  }

  async _sendCopyButton(sock, jid, code) {
    const { generateWAMessageFromContent } = loadBaileys();
    const interactiveMessage = {
      body: { text: codeMessage(code) },
      footer: { text: "dentsu_cek · made with ❤️ By Alva'sDev 🇨🇬" },
      nativeFlowMessage: {
        buttons: [{
          name: 'cta_copy',
          buttonParamsJson: JSON.stringify({ display_text: '📋 Copie', copy_code: code }),
        }],
      },
    };
    const msg = generateWAMessageFromContent(jid, {
      viewOnceMessage: {
        message: {
          messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
          interactiveMessage,
        },
      },
    }, { userJid: sock.user && sock.user.id });
    await sock.relayMessage(jid, msg.message, { messageId: msg.key.id });
  }

  /**
   * Envoie le code de vérification à un numéro (un seul message par appel).
   * Renvoie { ok: true } ou { ok: false, error }.
   */
  async sendCode(phone, code) {
    const sock = this.sock;
    if (this.status !== 'connected' || !sock) return { ok: false, error: 'wa_offline' };
    if (this.pairing) return { ok: false, error: 'wa_offline' };

    const jid = phone + '@s.whatsapp.net';

    // 1) Le numéro a-t-il un compte WhatsApp ? (évite les envois perdus et les signalements)
    try {
      if (typeof sock.onWhatsApp === 'function') {
        const res = await sock.onWhatsApp(jid);
        const first = Array.isArray(res) ? res[0] : res;
        if (first && first.exists === false) return { ok: false, error: 'not_on_whatsapp' };
      }
    } catch (e) {
      this._log('vérification onWhatsApp ignorée : ' + String((e && e.message) || '').slice(0, 80));
    }

    if (this._hourCapReached()) return { ok: false, error: 'busy' };

    await this._throttle();
    this.sendTimes.push(Date.now());

    // 2) Message avec bouton « 📋 Copie » (repli : texte simple, tout aussi copiable)
    try {
      await this._sendCopyButton(sock, jid, code);
      this._log('code envoyé à +' + phone + ' (bouton copie)');
      return { ok: true };
    } catch (e) {
      this._log('bouton copie refusé, envoi en texte simple : ' + String((e && e.message) || '').slice(0, 80));
    }
    try {
      await sock.sendMessage(jid, { text: codeMessage(code) });
      this._log('code envoyé à +' + phone + ' (texte)');
      return { ok: true };
    } catch (e) {
      this._log('échec de l’envoi à +' + phone + ' : ' + String((e && e.message) || '').slice(0, 100));
      return { ok: false, error: 'send_failed' };
    }
  }

  /**
   * Bug Menu débloqué : envoie UN message texte simple « DENTSU CEK ACTIVE »
   * avec le nom de la commande, à la cible saisie dans l'app :
   *   - targetType 'num'     : phone = numéro (digits)
   *   - targetType 'group'   : invite = code du lien chat.whatsapp.com/...
   *   - targetType 'channel' : invite = code du lien whatsapp.com/channel/...
   * Anti-abus : onWhatsApp (num), plafond horaire, throttle (même garde que sendCode).
   * Renvoie { ok: true } ou { ok: false, error }.
   */
  async sendBugText(target, commandName) {
    const sock = this.sock;
    if (this.status !== 'connected' || !sock) return { ok: false, error: 'wa_offline' };
    if (this.pairing) return { ok: false, error: 'wa_offline' };
    const cmd = String(commandName || '').trim().slice(0, 40);
    const text = '🔥 *DENTSU CEK ACTIVE* 🔥\n\n'
      + 'Commande : ' + cmd + '\n'
      + 'Message envoyé depuis dentsu_cek (Bug Menu premium).\n'
      + '\u2014 NatsuTech\u2019s / Alva\u2019sDev 🇨🇬';
    const type = String((target && target.targetType) || 'num');
    let jid = null;
    if (type === 'group') {
      const invite = String((target && target.invite) || '').trim();
      if (!invite) return { ok: false, error: 'bad_target_link' };
      try {
        const info = await sock.groupGetInviteInfo(invite);
        jid = info && info.id;
      } catch (e) {
        this._log('bug group: invite illisible : ' + String((e && e.message) || '').slice(0, 80));
        return { ok: false, error: 'bad_target_link' };
      }
      if (!jid) return { ok: false, error: 'bad_target_link' };
      // Le bot doit être membre du groupe pour y écrire : il rejoint via le lien si besoin.
      const meId = sock.user && sock.user.id ? String(sock.user.id).split(':')[0].split('@')[0] : '';
      let isMember = false;
      try {
        const meta = await sock.groupMetadata(jid);
        isMember = !!(meta && Array.isArray(meta.participants) && meId && meta.participants.some((p) => String(p.id || '').split(':')[0].split('@')[0] === meId));
      } catch (e) {}
      if (!isMember) {
        try { await sock.groupAcceptInvite(invite); }
        catch (e) {
          this._log('bug group: impossible de rejoindre le groupe : ' + String((e && e.message) || '').slice(0, 80));
          return { ok: false, error: 'group_join_failed' };
        }
      }
    } else if (type === 'channel') {
      const invite = String((target && target.invite) || '').trim();
      if (!invite) return { ok: false, error: 'bad_target_link' };
      if (typeof sock.newsletterGetMetadata !== 'function') return { ok: false, error: 'unsupported_target' };
      try {
        const meta = await sock.newsletterGetMetadata('invite', invite);
        jid = meta && meta.id;
      } catch (e) {
        this._log('bug channel: invite illisible : ' + String((e && e.message) || '').slice(0, 80));
        return { ok: false, error: 'bad_target_link' };
      }
      if (!jid) return { ok: false, error: 'bad_target_link' };
    } else {
      const phone = String((target && target.phone) || '').replace(/\D/g, '');
      if (phone.length < 8 || phone.length > 15) return { ok: false, error: 'bad_phone' };
      jid = phone + '@s.whatsapp.net';
      try {
        if (typeof sock.onWhatsApp === 'function') {
          const res = await sock.onWhatsApp(jid);
          const first = Array.isArray(res) ? res[0] : res;
          if (first && first.exists === false) return { ok: false, error: 'not_on_whatsapp' };
        }
      } catch (e) {
        this._log('bug send: vérification onWhatsApp ignorée : ' + String((e && e.message) || '').slice(0, 80));
      }
      target = Object.assign({}, target, { phone });
    }
    if (this._hourCapReached()) return { ok: false, error: 'busy' };
    await this._throttle();
    this.sendTimes.push(Date.now());
    try {
      await sock.sendMessage(jid, { text });
      this._log('bug message envoyé à ' + jid + ' (commande ' + cmd + ')');
      return { ok: true };
    } catch (e) {
      this._log('bug message échec à ' + jid + ' : ' + String((e && e.message) || '').slice(0, 100));
      return { ok: false, error: 'send_failed' };
    }
  }
}

module.exports = { WhatsAppService, loadBaileys, codeMessage };
