'use strict';
/*
 * PAIR BOT — relais sécurisé vers Mob-X-Ultra (Railway).
 *
 * Le navigateur ne parle jamais directement au bot : il appelle cette route
 * Vercel, qui relaie vers MOBX_URL (défaut : le bot Railway public) avec les
 * routes publiques /api/pair et /api/status de Mob-X-Ultra (jumelage sans
 * compte). Aucun secret n'est nécessaires côté dentsu_cek : la clé de
 * lecture d'une tentative est son identifiant aléatoire, connu du seul
 * téléphone qui l'a demandée.
 *
 *   POST /api/pair  { number }        -> { ok, attempt }
 *   GET  /api/pair?attempt=<id>       -> { ok, status: { attempt } }
 */
const MOBX = (process.env.MOBX_URL || 'https://mob-x-ultra-production.up.railway.app').replace(/\/+$/, '');

function cleanNumber(raw) {
  return String(raw || '').replace(/\D/g, '');
}

function send(res, code, obj) {
  res.status(code).json(obj);
}

async function callMobx(pathname, init) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 20000);
  try {
    const r = await fetch(MOBX + pathname, Object.assign({}, init, { signal: ctl.signal }));
    const data = await r.json().catch(() => null);
    return { status: r.status, data };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = async (req, res) => {
  try {
    if (req.method === 'GET') {
      const attempt = String((req.query && req.query.attempt) || '').replace(/[^A-Za-z0-9_-]/g, '').slice(0, 64);
      if (!attempt) return send(res, 400, { ok: false, error: 'bad_attempt' });
      const { status, data } = await callMobx('/api/status?attempt=' + encodeURIComponent(attempt), {
        headers: { accept: 'application/json' },
      });
      if (!data) return send(res, 502, { ok: false, error: 'bot_unreachable' });
      if (status >= 400) return send(res, status, { ok: false, error: (data && data.error) || 'bot_error' });
      const att = data.status && data.status.attempt ? data.status.attempt : null;
      return send(res, 200, { ok: true, status: { attempt: att } });
    }

    if (req.method === 'POST') {
      const body = await new Promise((resolve) => {
        let raw = '';
        req.on('data', (c) => { raw += c; if (raw.length > 4096) raw = raw.slice(0, 4096); });
        req.on('end', () => { try { resolve(JSON.parse(raw || '{}')); } catch (e) { resolve({}); } });
        req.on('error', () => resolve({}));
      });
      const number = cleanNumber(body && body.number);
      if (number.length < 8 || number.length > 15) {
        return send(res, 400, { ok: false, error: 'bad_phone' });
      }
      const { status, data } = await callMobx('/api/pair', {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({ number }),
      });
      if (!data) return send(res, 502, { ok: false, error: 'bot_unreachable' });
      if (status >= 400) return send(res, status, { ok: false, error: (data && data.error) || 'bot_error' });
      return send(res, 200, { ok: true, attempt: data.attempt || null });
    }

    return send(res, 405, { ok: false, error: 'method_not_allowed' });
  } catch (e) {
    return send(res, 502, { ok: false, error: 'bot_unreachable' });
  }
};
