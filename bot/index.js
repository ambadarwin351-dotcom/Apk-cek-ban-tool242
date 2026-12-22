'use strict';
/* index.js — bot dentsu_cek (Railway)
 *
 *  1) Bot Telegram (long polling getUpdates) réservé à l'admin :
 *       /reqpair <numéro>   jumelle UN numéro WhatsApp (remplace le précédent)
 *       /status             état de la session WhatsApp
 *       /cancel             annule un jumelage en cours
 *       /logout             déconnecte le numéro WhatsApp
 *  2) Serveur HTTP appelé uniquement par les routes Vercel de l'app :
 *       GET  /health          état (sans secret)
 *       POST /code/send       { phone }          → envoie un code à 6 chiffres
 *       POST /code/verify     { phone, code }    → vérifie le code
 *     Ces deux routes exigent l'en-tête  x-bot-secret: <BOT_SHARED_SECRET>.
 *
 * Variables d'environnement : TELEGRAM_BOT_TOKEN, ADMIN_TELEGRAM_ID,
 * BOT_SHARED_SECRET, AUTH_DIR (défaut ./auth), PORT (fourni par Railway).
 */
const http = require('node:http');
const crypto = require('node:crypto');
const path = require('node:path');
const { CodeStore, normalizePhone, normalizeCode } = require('./store');
const { WhatsAppService } = require('./wa');

const TELEGRAM_TOKEN = String(process.env.TELEGRAM_BOT_TOKEN || '').trim();
const ADMIN_ID = String(process.env.ADMIN_TELEGRAM_ID || '').trim();
const BOT_SECRET = String(process.env.BOT_SHARED_SECRET || '').trim();
const AUTH_DIR = process.env.AUTH_DIR || path.join(__dirname, 'auth');
const PORT = Number(process.env.PORT) || 8080;

function log(msg) {
  console.log(new Date().toISOString() + ' ' + msg);
}

/* ============================ Telegram ============================ */
const TG_API = TELEGRAM_TOKEN ? 'https://api.telegram.org/bot' + TELEGRAM_TOKEN : '';
let adminChatId = ADMIN_ID || null;
let tgOffset = 0;

async function tgCall(method, payload) {
  if (!TG_API) throw Object.assign(new Error('telegram_not_configured'), { tg: true });
  let res;
  try {
    res = await fetch(TG_API + '/' + method, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {}),
      signal: AbortSignal.timeout(45000),
    });
  } catch (e) {
    // Ne jamais journaliser l'URL (elle contient le jeton).
    throw Object.assign(new Error('telegram_' + (e && e.name === 'TimeoutError' ? 'timeout' : 'unreachable')), { tg: true });
  }
  const data = await res.json().catch(() => null);
  if (!data || !data.ok) {
    const err = new Error('telegram_http_' + res.status);
    err.tg = true;
    err.code = data && data.error_code;
    err.description = (data && data.description) || '';
    throw err;
  }
  return data.result;
}

async function tgSend(text, opts) {
  const chatId = (opts && opts.chatId) || adminChatId;
  if (!chatId) return false;
  try {
    await tgCall('sendMessage', {
      chat_id: chatId,
      text: String(text).slice(0, 4000),
      parse_mode: 'Markdown',
      disable_web_page_preview: true,
      ...(opts && opts.replyTo ? { reply_to_message_id: opts.replyTo, allow_sending_without_reply: true } : {}),
    });
    return true;
  } catch (e) {
    // Si Markdown pose problème, on renvoie en texte brut.
    try {
      await tgCall('sendMessage', {
        chat_id: chatId,
        text: String(text).slice(0, 4000),
        disable_web_page_preview: true,
      });
      return true;
    } catch (e2) {
      log('telegram: envoi impossible (' + (e2.message || 'erreur') + ')');
      return false;
    }
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function uptimeText() {
  const s = Math.floor(process.uptime());
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  return (h ? h + ' h ' : '') + m + ' min';
}

function helpText() {
  return '🤖 *dentsu_cek bot*\n\n' +
    'Commandes (admin) :\n' +
    '• /reqpair 242xxxx — jumeler un numéro WhatsApp (remplace l’actuel)\n' +
    '• /status — état de la session WhatsApp\n' +
    '• /cancel — annuler un jumelage en cours\n' +
    '• /logout — déconnecter le numéro WhatsApp';
}

function statusText() {
  const st = wa.statusInfo();
  let txt;
  if (st.status === 'connected') txt = '✅ WhatsApp connecté : +' + st.phone;
  else if (st.status === 'pairing') txt = '⏳ Jumelage en cours pour +' + (st.pairing ? st.pairing.phone : '?') + (st.pairing && st.pairing.hasCode ? ' (code envoyé)' : ' (code en attente…)');
  else if (st.status === 'connecting') txt = '🔄 Connexion à WhatsApp…';
  else txt = '⚪ Aucun numéro WhatsApp connecté. Utilise /reqpair <numéro>.';
  return txt + '\n\nCodes en attente : ' + store.size + '\nBot actif depuis : ' + uptimeText();
}

async function handleMessage(msg) {
  if (!msg || !msg.chat || !msg.from) return;
  const text = String(msg.text || '').trim();
  if (!text.startsWith('/')) return;   // le bot ne répond qu'aux commandes

  const chatId = msg.chat.id;
  const fromId = String(msg.from.id);
  const isAdmin = !!adminChatId && fromId === String(adminChatId);
  const reply = (t) => tgSend(t, { chatId, replyTo: msg.message_id });

  const parts = text.split(/\s+/);
  const cmd = parts[0].split('@')[0].toLowerCase();
  const arg = (parts[1] || '').trim();

  if (!isAdmin) {
    if (cmd === '/start' || cmd === '/help') { await reply('🤖 Bot privé.'); return; }
    await reply('⛔ Commande réservée à l’administrateur.');
    return;
  }

  if (cmd === '/start' || cmd === '/help') { await reply(helpText()); return; }

  if (cmd === '/status') { await reply(statusText()); return; }

  if (cmd === '/cancel') {
    const ok = wa.cancelPairing('demande admin');
    await reply(ok ? '🛑 Jumelage annulé.' : 'Aucun jumelage en cours.');
    return;
  }

  if (cmd === '/logout') {
    await wa.logout();
    await reply('👋 Numéro WhatsApp déconnecté. Utilise /reqpair <numéro> pour en connecter un autre.');
    return;
  }

  if (cmd === '/reqpair') {
    if (!arg) { await reply('Usage : /reqpair 242065141056'); return; }
    const phone = normalizePhone(arg);
    if (!phone) { await reply('❌ Numéro invalide. Format attendu : indicatif + numéro, sans + ni espaces (ex. 242065141056).'); return; }
    const already = wa.statusInfo();
    const r = await wa.pair(phone);
    if (!r.ok) { await reply('❌ Jumelage impossible : ' + (r.error || 'erreur')); return; }
    const replaced = already.phone ? '\n(Le numéro +' + already.phone + ' est remplacé : un seul numéro à la fois.)' : '';
    await reply('⏳ Jumelage de +' + phone + ' lancé…' + replaced + '\nLe code de jumelage arrive dans quelques secondes.');
    return;
  }

  await reply(helpText());
}

async function pollTelegram() {
  while (true) {
    try {
      const updates = await tgCall('getUpdates', { offset: tgOffset, timeout: 25, allowed_updates: ['message'] });
      for (const u of updates || []) {
        tgOffset = Math.max(tgOffset, (u.update_id || 0) + 1);
        if (u.message) {
          if (!adminChatId && u.message.from) {
            // ADMIN_TELEGRAM_ID absent : on mémorise l'expéditeur pour que /reqpair reste protégé par ce même id.
            adminChatId = String(u.message.from.id);
            log('telegram: premier expéditeur enregistré comme admin de session (définis ADMIN_TELEGRAM_ID pour fixer)');
          }
          try { await handleMessage(u.message); } catch (e) { log('telegram: commande en erreur (' + (e.message || 'erreur') + ')'); }
        }
      }
    } catch (e) {
      if (e && e.description && /409|terminated by other getUpdates/i.test(e.description)) {
        log('telegram: polling déjà lancé ailleurs (409) — nouvel essai dans 10 s');
        await sleep(10000);
      } else {
        log('telegram: ' + (e.message || 'erreur réseau') + ' — nouvel essai dans 4 s');
        await sleep(4000);
      }
    }
  }
}

/* ============================== HTTP ============================== */
const store = new CodeStore();
const wa = new WhatsAppService({ authDir: AUTH_DIR, log, notify: (t) => { tgSend(t); } });

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'content-length': Buffer.byteLength(data),
  });
  res.end(data);
}

function secretOk(req) {
  const got = String(req.headers['x-bot-secret'] || '');
  const a = Buffer.from(got);
  const b = Buffer.from(BOT_SECRET);
  return a.length === b.length && a.length > 0 && crypto.timingSafeEqual(a, b);
}

function readJson(req) {
  return new Promise((resolve) => {
    let raw = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 4096) { tooBig = true; req.destroy(); }
    });
    req.on('end', () => {
      if (tooBig) return resolve(null);
      try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

const ERROR_STATUS = {
  bad_phone: 400,
  bad_code_format: 400,
  bad_json: 400,
};

async function handleSend(res, body) {
  const r = store.request(body.phone);
  if (!r.ok) {
    const out = { ok: false, error: r.error };
    if (r.retryAfter) out.retryAfter = r.retryAfter;
    return json(res, ERROR_STATUS[r.error] || 429, out);
  }
  const sent = await wa.sendCode(r.phone, r.code);
  if (!sent.ok) {
    store.cancel(r.phone);   // le code n'est jamais arrivé : nouvelle demande autorisée tout de suite
    return json(res, sent.error === 'wa_offline' ? 503 : 502, { ok: false, error: sent.error });
  }
  log('code envoyé à +' + r.phone);
  return json(res, 200, { ok: true, expiresIn: r.ttlSec });
}

async function handleVerify(res, body) {
  const r = store.verify(body.phone, body.code);
  if (r.ok) {
    log('numéro vérifié +' + normalizePhone(body.phone));
    return json(res, 200, { ok: true });
  }
  const out = { ok: false, error: r.error };
  if (r.attemptsLeft != null) out.attemptsLeft = r.attemptsLeft;
  return json(res, ERROR_STATUS[r.error] || 400, out);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', 'http://localhost');
  const route = url.pathname.replace(/\/+$/, '') || '/';

  if (req.method === 'GET' && (route === '/' || route === '/health')) {
    return json(res, 200, {
      ok: true,
      service: 'dentsu-cek-bot',
      uptime: Math.floor(process.uptime()),
      telegram: !!TELEGRAM_TOKEN,
      secretConfigured: !!BOT_SECRET,
      pendingCodes: store.size,
      wa: wa.statusInfo(),
    });
  }

  if (req.method === 'POST' && (route === '/code/send' || route === '/code/verify')) {
    if (!BOT_SECRET) return json(res, 503, { ok: false, error: 'bot_not_configured' });
    if (!secretOk(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
    const body = await readJson(req);
    if (!body || typeof body !== 'object') return json(res, 400, { ok: false, error: 'bad_json' });
    try {
      if (route === '/code/send') return await handleSend(res, body);
      return await handleVerify(res, body);
    } catch (e) {
      log('http: erreur interne (' + (e && e.message ? e.message : 'erreur') + ')');
      return json(res, 500, { ok: false, error: 'internal_error' });
    }
  }

  return json(res, 404, { ok: false, error: 'not_found' });
});

/* ============================ démarrage ============================ */
async function main() {
  if (!TELEGRAM_TOKEN) log('⚠️ TELEGRAM_BOT_TOKEN manquant : le bot Telegram ne démarrera pas');
  if (!BOT_SECRET) log('⚠️ BOT_SHARED_SECRET manquant : /code/send et /code/verify refuseront tout');
  if (!ADMIN_ID) log('⚠️ ADMIN_TELEGRAM_ID manquant : le premier compte qui écrira au bot sera admin de session');

  // Un jeton mal saisi ne doit pas apparaître dans les logs : on n'affiche que sa longueur.
  log('dentsu_cek bot — démarrage (Node ' + process.version + ')');
  log('AUTH_DIR = ' + AUTH_DIR);

  server.listen(PORT, '0.0.0.0', () => log('HTTP en écoute sur le port ' + PORT));

  wa.resume().catch((e) => log('wa: ' + ((e && e.message) || 'erreur')));

  if (TELEGRAM_TOKEN) {
    // Vide les anciens updates en attente pour repartir proprement.
    pollTelegram().catch((e) => log('telegram: polling arrêté (' + ((e && e.message) || 'erreur') + ')'));
  }
}

async function shutdown() {
  log('arrêt demandé');
  try { server.close(); } catch (e) {}
  try { wa.cancelPairing('arrêt'); wa._clearReconnect(); wa._retireCurrent(); } catch (e) {}
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (require.main === module) {
  main().catch((e) => { log('démarrage impossible : ' + ((e && e.message) || 'erreur')); process.exit(1); });
}

module.exports = { server, store, wa, handleMessage, handleSend, handleVerify };
