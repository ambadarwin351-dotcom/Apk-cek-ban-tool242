/* Fonction Vercel : GET /api/check?number=<chiffres>
 *
 * Vérification du statut d'un numéro WhatsApp en DEUX sources, dans cet ordre :
 *
 *  1) Le bot Mob-X-Ultra (Railway) — via `onWhatsApp` (Baileys) : le bot,
 *     connecté à WhatsApp avec UN appareil lié, demande à WhatsApp si le
 *     numéro existe sur le réseau. `exists: true` = actif, `exists: false`
 *     = banni / non enregistré. Le numéro vérifié n'a PAS besoin d'être lié
 *     au bot : seul l'appareil du bot doit être connecté.
 *     → C'est la source la plus fiable : un vrai numéro banni qui garde un
 *       profil wa.me public est correctement vu comme banni, parce que
 *       WhatsApp répond lui-même « n'existe plus ».
 *
 *  2) Repli automatique : lecture de la page officielle https://wa.me/<numéro>
 *     avec un agent mobile Android (marqueur "wame_code=..." présent =
 *     enregistré). Marche même si le bot est éteint ou déconnecté.
 *
 * Réponse : { ok: true, number, registered: true|false, banned, source }
 *        ou { ok: false, error }
 */

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

const MOBX = (process.env.MOBX_URL || 'https://mob-x-ultra-production.up.railway.app').replace(/\/+$/, '');

function parseWaPage(html) {
  if (/wame_code=[A-Za-z0-9_-]+/.test(html)) return true;
  const og = /property="og:title" content="([^"]*)"/.exec(html);
  if (og && og[1] && og[1] !== 'Share on WhatsApp' && !/chat on whatsapp/i.test(og[1])) return true;
  if (/Chat on WhatsApp with/i.test(html)) return false;
  return null;
}

async function checkViaBot(number) {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 12000);
  try {
    const r = await fetch(MOBX + '/api/check?number=' + encodeURIComponent(number), {
      headers: { accept: 'application/json' },
      signal: ctl.signal,
    });
    const data = await r.json().catch(() => null);
    if (data && data.ok && typeof data.exists === 'boolean') return data.exists;
    return null; // bot joint mais pas de réponse exploitable, ou aucun appareil connecté
  } catch (e) {
    return null; // bot injoignable : on retombe sur wa.me
  } finally {
    clearTimeout(timer);
  }
}

async function checkViaWaMe(number) {
  const r = await fetch('https://wa.me/' + number, {
    redirect: 'follow',
    headers: {
      'User-Agent': MOBILE_UA,
      Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
      'Accept-Language': 'en-US,en;q=0.9',
    },
  });
  const html = await r.text();
  return parseWaPage(html);
}

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  if (req.method === 'OPTIONS') { res.status(204).end(); return; }
  if (req.method !== 'GET') { res.status(405).json({ ok: false, error: 'method' }); return; }

  const raw = req.query && req.query.number ? String(req.query.number) : '';
  const number = raw.replace(/\D/g, '');
  if (number.length < 6 || number.length > 15) {
    res.status(400).json({ ok: false, error: 'invalid_number' });
    return;
  }

  try {
    // Source 1 : le bot (le plus fiable). Le numéro vérifié n'a pas besoin
    // d'être lié au bot — seul un appareil bot doit être connecté.
    const viaBot = await checkViaBot(number);
    if (viaBot !== null) {
      res.status(200).json({ ok: true, number, registered: viaBot, banned: !viaBot, source: 'bot' });
      return;
    }

    // Source 2 : repli wa.me (marche même sans bot connecté).
    const registered = await checkViaWaMe(number);
    if (registered === null) {
      res.status(502).json({ ok: false, error: 'unreadable' });
      return;
    }
    res.status(200).json({ ok: true, number, registered, banned: !registered, source: 'wame' });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'upstream' });
  }
};
