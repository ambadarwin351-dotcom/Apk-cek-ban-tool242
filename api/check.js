/* Fonction Vercel : GET /api/check?number=<chiffres>
 *
 * Lit la page officielle https://wa.me/<numéro> avec un User-Agent Android Chrome.
 * WhatsApp n'ajoute le marqueur "wame_code=..." (numéro réellement enregistré) que
 * pour un agent mobile Android ; sans lui, tous les numéros semblent non enregistrés.
 *
 * Réponse : { ok: true, number, registered: true|false }
 *        ou { ok: false, error }
 */

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

function parseWaPage(html) {
  if (/wame_code=[A-Za-z0-9_-]+/.test(html)) return true;
  const og = /property="og:title" content="([^"]*)"/.exec(html);
  if (og && og[1] && og[1] !== 'Share on WhatsApp' && !/chat on whatsapp/i.test(og[1])) return true;
  if (/Chat on WhatsApp with/i.test(html)) return false;
  return null;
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
    const r = await fetch('https://wa.me/' + number, {
      redirect: 'follow',
      headers: {
        'User-Agent': MOBILE_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
    const html = await r.text();
    const registered = parseWaPage(html);
    if (registered === null) {
      res.status(502).json({ ok: false, error: 'unreadable' });
      return;
    }
    res.status(200).json({ ok: true, number, registered });
  } catch (e) {
    res.status(502).json({ ok: false, error: 'upstream' });
  }
};
