/* Service de vérification WhatsApp pour Abou Al-Meta.
 *
 * GET /api/check?number=<chiffres>
 *   Lit la page officielle https://wa.me/<numéro> avec un User-Agent Android Chrome.
 *   C'est la seule condition pour que WhatsApp renvoie le marqueur "wame_code=...",
 *   présent uniquement pour les numéros réellement enregistrés.
 *
 *   Réponse JSON :
 *     { ok: true, number, registered: true|false }
 *     { ok: false, error: 'invalid_number' | 'unreadable' | 'upstream' }
 */

const MOBILE_UA =
  'Mozilla/5.0 (Linux; Android 12; SM-A125F) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Mobile Safari/537.36';

const JSON_HEADERS = {
  'content-type': 'application/json; charset=utf-8',
  'cache-control': 'no-store',
  'access-control-allow-origin': '*',
};

function json(obj, status) {
  return new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });
}

// Analyse de la page wa.me :
//   wame_code=...            -> enregistré
//   og:title != "Share on WhatsApp" (compte business) -> enregistré
//   "Chat on WhatsApp with"  -> non enregistré (inexistant ou banni)
function parseWaPage(html) {
  if (/wame_code=[A-Za-z0-9_-]+/.test(html)) return true;
  const og = /property="og:title" content="([^"]*)"/.exec(html);
  if (og && og[1] && og[1] !== 'Share on WhatsApp' && !/chat on whatsapp/i.test(og[1])) return true;
  if (/Chat on WhatsApp with/i.test(html)) return false;
  return null;
}

async function handleCheck(url) {
  const number = (url.searchParams.get('number') || '').replace(/\D/g, '');
  if (number.length < 6 || number.length > 15) {
    return json({ ok: false, error: 'invalid_number' }, 400);
  }

  let res;
  try {
    res = await fetch('https://wa.me/' + number, {
      redirect: 'follow',
      headers: {
        'User-Agent': MOBILE_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
  } catch (e) {
    return json({ ok: false, error: 'upstream' }, 502);
  }

  let html = '';
  try {
    html = await res.text();
  } catch (e) {
    return json({ ok: false, error: 'upstream' }, 502);
  }

  const registered = parseWaPage(html);
  if (registered === null) return json({ ok: false, error: 'unreadable' }, 502);

  return json({ ok: true, number, registered }, 200);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === '/api/check') {
      if (request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: {
            'access-control-allow-origin': '*',
            'access-control-allow-methods': 'GET, OPTIONS',
            'access-control-max-age': '86400',
          },
        });
      }
      if (request.method !== 'GET') return json({ ok: false, error: 'method' }, 405);
      return handleCheck(url);
    }

    return env.ASSETS.fetch(request);
  },
};
