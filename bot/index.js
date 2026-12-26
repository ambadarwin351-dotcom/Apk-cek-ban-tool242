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
const fs = require('node:fs');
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
// Nom du bot (repli si getMe échoue) : le lien t.me/<bot>?start=<jeton> reste toujours valide.
const TG_FALLBACK_USERNAME = String(process.env.TELEGRAM_BOT_USERNAME || 'dentsu_project_bot').replace(/^@/, '').trim();
let adminChatId = ADMIN_ID || null;
let tgOffset = 0;
let tgUsername = '';

const START_TTL_MS = 10 * 60 * 1000;     // le lien « Démarrer » reste valable 10 minutes
const TG_LINKS_FILE = path.join(AUTH_DIR, 'tg-links.json');
let tgLinks = {};                         // { "<numéro>": "<chatId Telegram>" }
const pendingStarts = new Map();          // jeton → { phone, expiresAt }

function loadTgLinks() {
  try {
    const o = JSON.parse(fs.readFileSync(TG_LINKS_FILE, 'utf8'));
    if (o && typeof o === 'object') tgLinks = o;
  } catch (e) { tgLinks = {}; }
}

function saveTgLinks() {
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(TG_LINKS_FILE, JSON.stringify(tgLinks));
  } catch (e) { log('tg: liens non enregistrés'); }
}

function chatForPhone(phone) {
  const id = tgLinks[phone];
  return id ? String(id) : null;
}

function linkPhoneChat(phone, chatId) {
  tgLinks[phone] = String(chatId);
  saveTgLinks();
}

async function ensureBotUsername() {
  if (tgUsername) return tgUsername;
  if (!TG_API) return '';
  try {
    const me = await tgCall('getMe', {});
    if (me && me.username) tgUsername = String(me.username);
  } catch (e) {
    log('telegram: getMe impossible (' + (e.message || 'erreur') + ')');
  }
  return tgUsername || TG_FALLBACK_USERNAME;
}

function createStartToken(phone) {
  const now = Date.now();
  for (const [k, v] of pendingStarts) if (v.expiresAt <= now) pendingStarts.delete(k);
  const token = crypto.randomBytes(12).toString('hex');
  pendingStarts.set(token, { phone, expiresAt: now + START_TTL_MS });
  return token;
}

function codeTgText(code) {
  // Code en police monospace (un appui dessus le copie dans Telegram) + bouton « Copier le code ».
  return '🔐 *dentsu_cek* — code de vérification\n\n' +
    'Appuie longuement sur ce code puis « Copier » :\n' +
    code + '\n\n' +
    'Ton code : `' + code + '`\n\n' +
    '⏱ Valable 5 minutes. Après la copie, colle-le dans l’application dentsu_cek (bouton « Coller »).\n' +
    '🔒 Ne le partage avec personne.';
}

// Bouton Telegram natif : copie le code dans le presse-papiers en un appui (Bot API 7.11+).
function codeCopyMarkup(code) {
  return { inline_keyboard: [[{ text: '📋 Copier le code', copy_text: { text: String(code) } }]] };
}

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
      ...(opts && opts.markup ? { reply_markup: opts.markup } : {}),
    });
    return true;
  } catch (e) {
    // Si Markdown pose problème, on renvoie en texte brut (en gardant le bouton si possible).
    const tries = opts && opts.markup ? [true, false] : [false];
    for (const keepMarkup of tries) {
      try {
        await tgCall('sendMessage', {
          chat_id: chatId,
          text: String(text).slice(0, 4000),
          disable_web_page_preview: true,
          ...(keepMarkup ? { reply_markup: opts.markup } : {}),
        });
        return true;
      } catch (e2) {
        log('telegram: envoi impossible (' + (e2.message || 'erreur') + ')');
      }
    }
    return false;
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

  // Lien venu de l'app : /start <jeton> → envoie le code de vérification dans cette discussion.
  if ((cmd === '/start') && arg) {
    const rec = pendingStarts.get(arg);
    const expire = !rec || rec.expiresAt <= Date.now();
    if (expire) {
      if (rec) pendingStarts.delete(arg);
      await reply('⌛ Ce lien a expiré. Retourne dans l’application dentsu_cek et appuie de nouveau sur « Recevoir le code ».');
      return;
    }
    pendingStarts.delete(arg);   // usage unique
    const r = store.request(rec.phone);
    if (!r.ok) {
      if (r.error === 'rate_limited') { await reply('⏳ Patiente ' + (r.retryAfter || 60) + ' s avant de demander un nouveau code.'); return; }
      await reply('❌ Numéro invalide. Retourne dans l’application.');
      return;
    }
    const okMsg = await tgSend(codeTgText(r.code), { chatId, markup: codeCopyMarkup(r.code) });
    if (!okMsg) {
      store.cancel(r.phone);
      await reply('❌ Envoi impossible pour le moment. Retourne dans l’application et réessaie.');
      return;
    }
    linkPhoneChat(r.phone, chatId);
    log('code envoyé sur Telegram à +' + r.phone);
    return;
  }

  if (!isAdmin) {
    if (cmd === '/start' || cmd === '/help') {
      await reply('🤖 *dentsu_cek* — les codes de vérification arrivent ici.\n\nOuvre l’application dentsu_cek et appuie sur « Recevoir le code » : tu recevras un lien à ouvrir ici pour recevoir ton code.');
      return;
    }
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

function readJson(req, maxBytes) {
  const limit = maxBytes || 4096;
  return new Promise((resolve) => {
    let raw = '';
    let tooBig = false;
    req.on('data', (chunk) => {
      if (tooBig) return;
      raw += chunk;
      if (raw.length > limit) { tooBig = true; raw = ''; }
    });
    req.on('end', () => {
      if (tooBig) return resolve(null);
      try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve(null); }
    });
    req.on('error', () => resolve(null));
  });
}

/* ---------------- Broadcasts (messages envoyés depuis l'app admin) ----------------
 * Stockés dans AUTH_DIR/broadcasts.json (volume Railway), les 20 derniers.
 * L'app les récupère via /api/broadcast (Vercel) et affiche le dernier non vu. */
const BROADCASTS_FILE = path.join(AUTH_DIR, 'broadcasts.json');
let broadcasts = [];

function loadBroadcasts() {
  try {
    const o = JSON.parse(fs.readFileSync(BROADCASTS_FILE, 'utf8'));
    if (Array.isArray(o)) broadcasts = o.filter((b) => b && typeof b.id === 'string' && typeof b.text === 'string');
  } catch (e) { broadcasts = []; }
}

function saveBroadcasts() {
  try {
    fs.mkdirSync(AUTH_DIR, { recursive: true });
    fs.writeFileSync(BROADCASTS_FILE, JSON.stringify(broadcasts));
  } catch (e) { log('broadcast: enregistrement impossible'); }
}

const ERROR_STATUS = {
  bad_phone: 400,
  bad_code_format: 400,
  bad_json: 400,
};

async function handleSend(res, body) {
  const phone = normalizePhone(body && body.phone);
  if (!phone) return json(res, 400, { ok: false, error: 'bad_phone' });
  const channelRaw = String((body && (body.channel || body.method || body.via)) || 'telegram').toLowerCase();
  const channel = (channelRaw === 'whatsapp' || channelRaw === 'wa') ? 'whatsapp' : 'telegram';
  if (channel === 'whatsapp') {
    const r = store.request(phone);
    if (!r.ok) {
      const out = { ok: false, error: r.error };
      if (r.retryAfter) out.retryAfter = r.retryAfter;
      return json(res, ERROR_STATUS[r.error] || 429, out);
    }
    const sent = await wa.sendCode(r.phone, r.code);
    if (!sent || !sent.ok) {
      store.cancel(r.phone);
      const err = (sent && sent.error) || 'send_failed';
      const status = err === 'not_on_whatsapp' ? 400 : (err === 'wa_offline' || err === 'busy') ? 503 : 502;
      return json(res, status, { ok: false, error: err });
    }
    log('code envoyé sur WhatsApp à +' + r.phone);
    return json(res, 200, { ok: true, via: 'whatsapp', expiresIn: r.ttlSec });
  }
  if (!TELEGRAM_TOKEN) return json(res, 503, { ok: false, error: 'telegram_unavailable' });

  // Numéro jamais lié à Telegram : on renvoie un lien « Démarrer » (usage unique).
  const chatId = chatForPhone(phone);
  if (!chatId) {
    const uname = await ensureBotUsername();
    if (!uname) return json(res, 503, { ok: false, error: 'telegram_unavailable' });
    const token = createStartToken(phone);
    return json(res, 200, {
      ok: true,
      via: 'telegram',
      needStart: true,
      tgUrl: 'https://t.me/' + uname + '?start=' + token,
      expiresIn: 300,
    });
  }

  const r = store.request(phone);
  if (!r.ok) {
    const out = { ok: false, error: r.error };
    if (r.retryAfter) out.retryAfter = r.retryAfter;
    return json(res, ERROR_STATUS[r.error] || 429, out);
  }
  const sent = await tgSend(codeTgText(r.code), { chatId, markup: codeCopyMarkup(r.code) });
  if (!sent) {
    store.cancel(r.phone);   // le code n'est jamais arrivé : nouvelle demande autorisée tout de suite
    return json(res, 502, { ok: false, error: 'tg_send_failed' });
  }
  log('code envoyé sur Telegram à +' + r.phone);
  return json(res, 200, { ok: true, via: 'telegram', expiresIn: r.ttlSec });
}

async function handleBugSend(res, body) {
  const cmdRaw = String((body && (body.command || body.name)) || '').trim();
  if (!cmdRaw || cmdRaw.length > 40) return json(res, 400, { ok: false, error: 'bad_command' });
  const targetType = String((body && body.targetType) || (body && body.phone ? 'num' : '')).trim().toLowerCase();
  let target = null;
  if (targetType === 'num') {
    const phone = normalizePhone(body && body.phone);
    if (!phone) return json(res, 400, { ok: false, error: 'bad_phone' });
    target = { targetType: 'num', phone };
  } else if (targetType === 'group' || targetType === 'channel') {
    const invite = String((body && body.invite) || '').trim();
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(invite)) return json(res, 400, { ok: false, error: 'bad_target_link' });
    target = { targetType, invite };
  } else {
    return json(res, 400, { ok: false, error: 'bad_target' });
  }
  const r = await wa.sendBugText(target, cmdRaw);
  if (!r || !r.ok) {
    const err = (r && r.error) || 'send_failed';
    const status = err === 'not_on_whatsapp' || err === 'bad_phone' || err === 'bad_target_link' ? 400 : (err === 'wa_offline' || err === 'busy') ? 503 : 502;
    return json(res, status, { ok: false, error: err });
  }
  log('bug envoyé sur WhatsApp (' + targetType + ') commande ' + cmdRaw);
  return json(res, 200, { ok: true });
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
      botUsername: tgUsername || TG_FALLBACK_USERNAME || null,
      pendingCodes: store.size,
      telegramLinked: Object.keys(tgLinks).length,
      broadcasts: broadcasts.length,
      wa: wa.statusInfo(),
    });
  }

  if (route === '/broadcast' || route === '/broadcast/latest') {
    if (!BOT_SECRET) return json(res, 503, { ok: false, error: 'bot_not_configured' });
    if (!secretOk(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
    if (req.method === 'GET' && route === '/broadcast/latest') {
      const item = broadcasts.length ? broadcasts[broadcasts.length - 1] : null;
      return json(res, 200, { ok: true, item });
    }
    if (req.method === 'POST' && route === '/broadcast') {
      const body = await readJson(req, 3200 * 1024);
      if (!body || typeof body !== 'object') return json(res, 400, { ok: false, error: 'bad_json' });
      const text = String(body.text == null ? '' : body.text).trim();
      if (!text) return json(res, 400, { ok: false, error: 'bad_text' });
      if (text.length > 1500) return json(res, 400, { ok: false, error: 'text_too_long' });
      let image = '';
      if (body.image) {
        if (typeof body.image !== 'string' || !/^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(body.image)) {
          return json(res, 400, { ok: false, error: 'bad_image' });
        }
        if (body.image.length > 2_600_000) return json(res, 413, { ok: false, error: 'image_too_large' });
        image = body.image;
      }
      const item = { id: Date.now().toString(36) + crypto.randomBytes(2).toString('hex'), text, image, at: Date.now() };
      broadcasts.push(item);
      if (broadcasts.length > 20) broadcasts = broadcasts.slice(-20);
      saveBroadcasts();
      log('broadcast enregistré (' + text.length + ' car., image ' + (image ? 'oui' : 'non') + ')');
      return json(res, 200, { ok: true, item: { id: item.id, text: item.text, image: item.image, at: item.at } });
    }
    return json(res, 405, { ok: false, error: 'method_not_allowed' });
  }

  if (req.method === 'POST' && (route === '/code/send' || route === '/code/verify' || route === '/bug/send')) {
    if (!BOT_SECRET) return json(res, 503, { ok: false, error: 'bot_not_configured' });
    if (!secretOk(req)) return json(res, 401, { ok: false, error: 'unauthorized' });
    const body = await readJson(req);
    if (!body || typeof body !== 'object') return json(res, 400, { ok: false, error: 'bad_json' });
    try {
      if (route === '/code/send') return await handleSend(res, body);
      if (route === '/bug/send') return await handleBugSend(res, body);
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

  loadTgLinks();
  loadBroadcasts();
  server.listen(PORT, '0.0.0.0', () => log('HTTP en écoute sur le port ' + PORT));

  wa.resume().catch((e) => log('wa: ' + ((e && e.message) || 'erreur')));

  if (TELEGRAM_TOKEN) {
    ensureBotUsername().then((u) => { if (u) log('telegram: bot @' + u); });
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

module.exports = { server, store, wa, handleMessage, handleSend, handleVerify, handleBugSend };
