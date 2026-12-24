/* Fonction Vercel : /api/broadcast
 *
 * GET  → { ok: true, item: { id, text, image, at } | null }
 *        dernier message envoyé depuis l'app (texte + image éventuelle en data URL).
 * POST → { code, text, image? }  (réservé au développeur : code « dev app piece »)
 *        → { ok: true, item }  ou  { ok: false, error }.
 *
 * Les messages sont stockés par le bot Railway (volume AUTH_DIR), jamais dans l'app.
 * Variables d'environnement Vercel : BOT_URL, BOT_SHARED_SECRET, BROADCAST_CODE (optionnel).
 */
const TIMEOUT_MS = 20000;
const IMAGE_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/;
const MAX_IMAGE_CHARS = 2600000;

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

async function callBot(cfg, method, path, payload) {
  try {
    const res = await fetch(cfg.url + path, {
      method,
      headers: {
        'content-type': 'application/json',
        'x-bot-secret': cfg.secret,
      },
      body: payload === undefined ? undefined : JSON.stringify(payload),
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

function cleanItem(it) {
  if (!it || typeof it !== 'object') return null;
  if (typeof it.id !== 'string' || typeof it.text !== 'string') return null;
  const out = { id: it.id.slice(0, 40), text: it.text.slice(0, 1500), at: Number(it.at) || 0, image: '' };
  if (typeof it.image === 'string' && IMAGE_RE.test(it.image) && it.image.length <= MAX_IMAGE_CHARS) out.image = it.image;
  return out;
}

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }

  const cfg = botConfig();
  if (!cfg) { res.status(503).json({ ok: false, error: 'service_not_configured' }); return; }

  if (req.method === 'GET') {
    const out = await callBot(cfg, 'GET', '/broadcast/latest');
    if (!out.body || out.body.ok !== true) {
      const err = (out.body && typeof out.body.error === 'string') ? out.body.error : 'bot_unreachable';
      res.status(out.status >= 400 && out.status < 600 ? out.status : 502).json({ ok: false, error: err });
      return;
    }
    res.status(200).json({ ok: true, item: cleanItem(out.body.item) });
    return;
  }

  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  const body = readBody(req);
  if (!body || typeof body !== 'object') { res.status(400).json({ ok: false, error: 'bad_request' }); return; }

  const adminCode = String(process.env.BROADCAST_CODE || 'alvam888');
  if (String(body.code == null ? '' : body.code) !== adminCode) {
    res.status(403).json({ ok: false, error: 'bad_code' });
    return;
  }

  const text = String(body.text == null ? '' : body.text).trim();
  if (!text) { res.status(400).json({ ok: false, error: 'bad_text' }); return; }
  if (text.length > 1500) { res.status(400).json({ ok: false, error: 'text_too_long' }); return; }

  const payload = { text };
  if (body.image) {
    if (typeof body.image !== 'string' || !IMAGE_RE.test(body.image)) {
      res.status(400).json({ ok: false, error: 'bad_image' });
      return;
    }
    if (body.image.length > MAX_IMAGE_CHARS) { res.status(413).json({ ok: false, error: 'image_too_large' }); return; }
    payload.image = body.image;
  }

  const out = await callBot(cfg, 'POST', '/broadcast', payload);
  const b = out.body || {};
  if (b.ok !== true) {
    res.status(out.status >= 400 && out.status < 600 ? out.status : 502).json({
      ok: false,
      error: typeof b.error === 'string' ? b.error : 'broadcast_failed',
    });
    return;
  }
  res.status(200).json({ ok: true, item: cleanItem(b.item) });
}

module.exports = handler;
