/* Fonction Vercel : POST /api/send-code
 *
 * Corps : { "phone": "242065141056" }
 * Réponse : { ok: true, expiresIn: 300 }
 *        ou { ok: false, error, retryAfter? }
 *
 * Le code est créé et stocké côté serveur (bot Railway), jamais dans l'app.
 * Variables d'environnement Vercel : BOT_URL, BOT_SHARED_SECRET.
 */
const TIMEOUT_MS = 15000;

function botConfig() {
  const url = String(process.env.BOT_URL || '').trim().replace(/\/+$/, '');
  const secret = String(process.env.BOT_SHARED_SECRET || '').trim();
  if (!url || !secret) return null;
  return { url, secret };
}

function readBody(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string' && req.body.trim()) {
    try { return JSON.parse(req.body); } catch (e) { return null; }
  }
  return null;
}

async function callBot(cfg, path, payload) {
  try {
    const res = await fetch(cfg.url + path, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-bot-secret': cfg.secret,
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    let data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!data || typeof data !== 'object') {
      return { status: 502, body: { ok: false, error: 'bot_bad_response' } };
    }
    return { status: res.status, body: data };
  } catch (e) {
    const timeout = e && (e.name === 'TimeoutError' || e.name === 'AbortError');
    return { status: 504, body: { ok: false, error: timeout ? 'bot_timeout' : 'bot_unreachable' } };
  }
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  const cfg = botConfig();
  if (!cfg) { res.status(503).json({ ok: false, error: 'service_not_configured' }); return; }

  const body = readBody(req);
  if (!body || typeof body !== 'object') { res.status(400).json({ ok: false, error: 'bad_request' }); return; }

  const phone = String(body.phone == null ? '' : body.phone).replace(/\D/g, '');
  if (phone.length < 8 || phone.length > 15 || phone.startsWith('0')) {
    res.status(400).json({ ok: false, error: 'bad_phone' });
    return;
  }

  const channelRaw = String((body && (body.channel || body.method || body.via)) || 'telegram').toLowerCase();
  const channel = (channelRaw === 'whatsapp' || channelRaw === 'wa') ? 'whatsapp' : 'telegram';
  const out = await callBot(cfg, '/code/send', { phone, channel });
  // Seuls les champs connus sont renvoyés à l'app (pas de détail interne du bot).
  const b = out.body || {};
  const clean = { ok: !!b.ok };
  if (!b.ok) {
    clean.error = typeof b.error === 'string' ? b.error : 'send_failed';
    if (Number.isFinite(Number(b.retryAfter))) clean.retryAfter = Number(b.retryAfter);
  } else {
    if (Number.isFinite(Number(b.expiresIn))) clean.expiresIn = Number(b.expiresIn);
    if (b.via === 'telegram' || b.via === 'whatsapp') clean.via = b.via;
    if (b.needStart === true && typeof b.tgUrl === 'string' &&
        /^https:\/\/t\.me\/[A-Za-z0-9_]{3,64}\?start=[A-Za-z0-9_-]{1,64}$/.test(b.tgUrl)) {
      clean.needStart = true;
      clean.tgUrl = b.tgUrl;
    }
  }
  res.status(out.status >= 200 && out.status < 600 ? out.status : 502).json(clean);
}

module.exports = handler;
module.exports.callBot = callBot;
module.exports.readBody = readBody;
