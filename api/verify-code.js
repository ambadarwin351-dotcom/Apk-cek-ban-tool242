/* Fonction Vercel : POST /api/verify-code
 *
 * Corps : { "phone": "242065141056", "code": "123456" }
 * Réponse : { ok: true }
 *        ou { ok: false, error, attemptsLeft? }
 *
 * La vérification (5 minutes, 3 essais max) est faite côté serveur par le bot Railway.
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
  const code = String(body.code == null ? '' : body.code).replace(/\D/g, '');
  if (phone.length < 8 || phone.length > 15 || phone.startsWith('0')) {
    res.status(400).json({ ok: false, error: 'bad_phone' });
    return;
  }
  if (!/^\d{6}$/.test(code)) {
    res.status(400).json({ ok: false, error: 'bad_code_format' });
    return;
  }

  const out = await callBot(cfg, '/code/verify', { phone, code });
  const b = out.body || {};
  const clean = { ok: !!b.ok };
  if (!b.ok) {
    clean.error = typeof b.error === 'string' ? b.error : 'verify_failed';
    if (b.attemptsLeft != null && Number.isFinite(Number(b.attemptsLeft))) clean.attemptsLeft = Number(b.attemptsLeft);
  }
  res.status(out.status >= 200 && out.status < 600 ? out.status : 502).json(clean);
}

module.exports = handler;
module.exports.callBot = callBot;
module.exports.readBody = readBody;
