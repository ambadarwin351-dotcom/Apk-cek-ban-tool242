/* Fonction Vercel : POST /api/bug-send
 *
 * Bug Menu débloqué (premium/code admin côté app) : envoie UN message texte
 * simple « DENTSU CEK ACTIVE — commande : <nom> » au numéro saisi dans l'app.
 * Même chemin que l'inscription (/api/send-code) : Vercel -> bot Railway
 * dentsu_cek via BOT_URL + x-bot-secret -> POST /bug/send.
 * Aucun lien avec Mob-X-Ultra. Aucun payload : texte simple uniquement.
 *
 * Corps : { targetType: "num"|"group"|"channel", phone/invite, command }
 * Réponse : { ok: true } ou { ok: false, error }
 * Variables d'environnement Vercel : BOT_URL, BOT_SHARED_SECRET.
 */
const TIMEOUT_MS = 20000;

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

// Noms de commandes Bug Menu autorisés (liste blanche stricte).
const ALLOWED_COMMANDS = [
  'bulldozer', 'crash-invisible', 'freezer-ui', 'ios-killer', 'null-hard',
  'delay-ghost', 'crash-gc', 'fc-gc', 'ban-gc', 'kill-ch', 'block-ch',
];

async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'POST') { res.status(405).json({ ok: false, error: 'method_not_allowed' }); return; }

  const cfg = botConfig();
  if (!cfg) { res.status(503).json({ ok: false, error: 'service_not_configured' }); return; }

  const body = readBody(req);
  if (!body || typeof body !== 'object') { res.status(400).json({ ok: false, error: 'bad_request' }); return; }

  const targetType = String(body.targetType || (body.phone ? 'num' : '')).trim().toLowerCase();
  const payload = {};
  if (targetType === 'num') {
    const phone = String(body.phone == null ? '' : body.phone).replace(/\D/g, '');
    if (phone.length < 8 || phone.length > 15 || phone.startsWith('0')) {
      res.status(400).json({ ok: false, error: 'bad_phone' });
      return;
    }
    payload.targetType = 'num'; payload.phone = phone;
  } else if (targetType === 'group' || targetType === 'channel') {
    const invite = String(body.invite == null ? '' : body.invite).trim();
    if (!/^[A-Za-z0-9_-]{8,40}$/.test(invite)) {
      res.status(400).json({ ok: false, error: 'bad_target_link' });
      return;
    }
    payload.targetType = targetType; payload.invite = invite;
  } else {
    res.status(400).json({ ok: false, error: 'bad_target' });
    return;
  }

  const command = String(body.command == null ? '' : body.command).trim().toLowerCase();
  if (!ALLOWED_COMMANDS.includes(command)) {
    res.status(400).json({ ok: false, error: 'bad_command' });
    return;
  }
  payload.command = command;

  const out = await callBot(cfg, '/bug/send', payload);
  const b = out.body || {};
  if (b.ok !== true) {
    res.status(out.status >= 400 && out.status < 600 ? out.status : 502).json({
      ok: false,
      error: typeof b.error === 'string' ? b.error : 'send_failed',
    });
    return;
  }
  res.status(200).json({ ok: true });
}

module.exports = handler;
