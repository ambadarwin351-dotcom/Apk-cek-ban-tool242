/* dentsu_cek — WhatsApp number checker (PWA)
 *
 * Vérification en direct (aucune clé requise) :
 *   L'app appelle son propre service /api/check?number=<chiffres> (src/worker.js) qui lit
 *   la page publique https://wa.me/<numéro> avec un agent mobile Android. Le marqueur
 *   "wame_code=..." n'est renvoyé que pour les numéros réellement enregistrés sur WhatsApp.
 *
 * API dédiée (optionnelle) :
 *   Renseigner CHECK_API avec un endpoint appelé ainsi :  CHECK_API + "<chiffres>"
 *   JSON attendu (une de ces formes) :
 *     { "registered": true|false } | { "banned": true|false } |
 *     { "exists": true|false }     | { "status": "banned" | "active" }
 */
const CHECK_API = '';

const $ = (id) => document.getElementById(id);

const ccEl = $('cc');
const numEl = $('num');
const phoneRow = document.querySelector('.phone-row');
const checkBtn = $('checkBtn');
const scanEl = $('scan');
const resultEl = $('result');
const logEl = $('log');
const barFill = $('barFill');
const scanTarget = $('scanTarget');

// dial code -> [ISO country, french name]
const COUNTRIES = {
  1: ['US', 'États-Unis / Canada'], 7: ['RU', 'Russie'], 20: ['EG', 'Égypte'], 27: ['ZA', 'Afrique du Sud'],
  30: ['GR', 'Grèce'], 31: ['NL', 'Pays-Bas'], 32: ['BE', 'Belgique'], 33: ['FR', 'France'], 34: ['ES', 'Espagne'],
  36: ['HU', 'Hongrie'], 39: ['IT', 'Italie'], 40: ['RO', 'Roumanie'], 41: ['CH', 'Suisse'], 43: ['AT', 'Autriche'],
  44: ['GB', 'Royaume-Uni'], 45: ['DK', 'Danemark'], 46: ['SE', 'Suède'], 47: ['NO', 'Norvège'], 48: ['PL', 'Pologne'],
  49: ['DE', 'Allemagne'], 51: ['PE', 'Pérou'], 52: ['MX', 'Mexique'], 53: ['CU', 'Cuba'], 54: ['AR', 'Argentine'],
  55: ['BR', 'Brésil'], 56: ['CL', 'Chili'], 57: ['CO', 'Colombie'], 58: ['VE', 'Venezuela'], 60: ['MY', 'Malaisie'],
  61: ['AU', 'Australie'], 62: ['ID', 'Indonésie'], 63: ['PH', 'Philippines'], 64: ['NZ', 'Nouvelle-Zélande'],
  65: ['SG', 'Singapour'], 66: ['TH', 'Thaïlande'], 81: ['JP', 'Japon'], 82: ['KR', 'Corée du Sud'], 84: ['VN', 'Vietnam'],
  86: ['CN', 'Chine'], 90: ['TR', 'Turquie'], 91: ['IN', 'Inde'], 92: ['PK', 'Pakistan'], 93: ['AF', 'Afghanistan'],
  94: ['LK', 'Sri Lanka'], 95: ['MM', 'Myanmar'], 98: ['IR', 'Iran'], 212: ['MA', 'Maroc'], 213: ['DZ', 'Algérie'],
  216: ['TN', 'Tunisie'], 218: ['LY', 'Libye'], 220: ['GM', 'Gambie'], 221: ['SN', 'Sénégal'], 222: ['MR', 'Mauritanie'],
  223: ['ML', 'Mali'], 224: ['GN', 'Guinée'], 225: ['CI', "Côte d'Ivoire"], 226: ['BF', 'Burkina Faso'],
  227: ['NE', 'Niger'], 228: ['TG', 'Togo'], 229: ['BJ', 'Bénin'], 230: ['MU', 'Maurice'], 231: ['LR', 'Liberia'],
  232: ['SL', 'Sierra Leone'], 233: ['GH', 'Ghana'], 234: ['NG', 'Nigéria'], 235: ['TD', 'Tchad'], 236: ['CF', 'Centrafrique'],
  237: ['CM', 'Cameroun'], 238: ['CV', 'Cap-Vert'], 239: ['ST', 'Sao Tomé-et-Principe'], 240: ['GQ', 'Guinée équatoriale'],
  241: ['GA', 'Gabon'], 242: ['CG', 'Congo-Brazzaville'], 243: ['CD', 'RD Congo'], 244: ['AO', 'Angola'],
  245: ['GW', 'Guinée-Bissau'], 246: ['IO', 'Diego Garcia'], 248: ['SC', 'Seychelles'], 249: ['SD', 'Soudan'],
  250: ['RW', 'Rwanda'], 251: ['ET', 'Éthiopie'], 252: ['SO', 'Somalie'], 253: ['DJ', 'Djibouti'], 254: ['KE', 'Kenya'],
  255: ['TZ', 'Tanzanie'], 256: ['UG', 'Ouganda'], 257: ['BI', 'Burundi'], 258: ['MZ', 'Mozambique'], 260: ['ZM', 'Zambie'],
  261: ['MG', 'Madagascar'], 262: ['RE', 'La Réunion'], 263: ['ZW', 'Zimbabwe'], 264: ['NA', 'Namibie'], 265: ['MW', 'Malawi'],
  266: ['LS', 'Lesotho'], 267: ['BW', 'Botswana'], 268: ['SZ', 'Eswatini'], 269: ['KM', 'Comores'], 297: ['AW', 'Aruba'],
  298: ['FO', 'Féroé'], 299: ['GL', 'Groenland'], 350: ['GI', 'Gibraltar'], 351: ['PT', 'Portugal'], 352: ['LU', 'Luxembourg'],
  353: ['IE', 'Irlande'], 354: ['IS', 'Islande'], 355: ['AL', 'Albanie'], 356: ['MT', 'Malte'], 357: ['CY', 'Chypre'],
  358: ['FI', 'Finlande'], 359: ['BG', 'Bulgarie'], 370: ['LT', 'Lituanie'], 371: ['LV', 'Lettonie'], 372: ['EE', 'Estonie'],
  373: ['MD', 'Moldavie'], 374: ['AM', 'Arménie'], 375: ['BY', 'Biélorussie'], 380: ['UA', 'Ukraine'], 381: ['RS', 'Serbie'],
  385: ['HR', 'Croatie'], 386: ['SI', 'Slovénie'], 387: ['BA', 'Bosnie'], 389: ['MK', 'Macédoine'], 420: ['CZ', 'Tchéquie'],
  421: ['SK', 'Slovaquie'], 423: ['LI', 'Liechtenstein'], 501: ['BZ', 'Belize'], 502: ['GT', 'Guatemala'], 503: ['SV', 'Salvador'],
  504: ['HN', 'Honduras'], 505: ['NI', 'Nicaragua'], 506: ['CR', 'Costa Rica'], 507: ['PA', 'Panama'], 509: ['HT', 'Haïti'],
  591: ['BO', 'Bolivie'], 592: ['GY', 'Guyana'], 593: ['EC', 'Équateur'], 595: ['PY', 'Paraguay'], 597: ['SR', 'Suriname'],
  598: ['UY', 'Uruguay'], 673: ['BN', 'Brunei'], 674: ['NR', 'Nauru'], 675: ['PG', 'Papouasie'], 676: ['TO', 'Tonga'],
  677: ['SB', 'Salomon'], 679: ['FJ', 'Fidji'], 680: ['PW', 'Palaos'], 682: ['CK', 'Cook'], 685: ['WS', 'Samoa'],
  686: ['KI', 'Kiribati'], 687: ['NC', 'Nouvelle-Calédonie'], 688: ['TV', 'Tuvalu'], 689: ['PF', 'Polynésie fr.'],
  690: ['TK', 'Tokelau'], 691: ['FM', 'Micronésie'], 692: ['MH', 'Marshall'], 850: ['KP', 'Corée du Nord'],
  852: ['HK', 'Hong Kong'], 853: ['MO', 'Macao'], 855: ['KH', 'Cambodge'], 856: ['LA', 'Laos'], 880: ['BD', 'Bangladesh'],
  886: ['TW', 'Taïwan'], 960: ['MV', 'Maldives'], 961: ['LB', 'Liban'], 962: ['JO', 'Jordanie'], 963: ['SY', 'Syrie'],
  964: ['IQ', 'Irak'], 965: ['KW', 'Koweït'], 966: ['SA', 'Arabie saoudite'], 967: ['YE', 'Yémen'], 968: ['OM', 'Oman'],
  970: ['PS', 'Palestine'], 971: ['AE', 'Émirats arabes unis'], 972: ['IL', 'Israël'], 973: ['BH', 'Bahreïn'],
  974: ['QA', 'Qatar'], 975: ['BT', 'Bhoutan'], 976: ['MN', 'Mongolie'], 977: ['NP', 'Népal'], 992: ['TJ', 'Tadjikistan'],
  993: ['TM', 'Turkménistan'], 994: ['AZ', 'Azerbaïdjan'], 995: ['GE', 'Géorgie'], 996: ['KG', 'Kirghizistan'],
  998: ['UZ', 'Ouzbékistan'], 383: ['XK', 'Kosovo'],
};

const DIAL_CODES = Object.keys(COUNTRIES).map(Number).sort((a, b) => b - a);

function splitCountry(full) {
  for (const code of DIAL_CODES) {
    const s = String(code);
    if (full.startsWith(s) && full.length - s.length >= 6) {
      return { code: s, rest: full.slice(s.length), info: COUNTRIES[code] };
    }
  }
  return { code: '', rest: full, info: null };
}

function flagEmoji(iso) {
  return iso.toUpperCase().replace(/./g, (c) => String.fromCodePoint(127397 + c.charCodeAt(0)));
}

function prettyNumber(cc, rest) {
  const groups = rest.replace(/(\d{2})(?=\d)/g, '$1 ').trim();
  return `+${cc} ${groups}`;
}

function toast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.hidden = false;
  clearTimeout(toast._t);
  toast._t = setTimeout(() => { t.hidden = true; }, 1900);
}

// Langue choisie (même stockage que l'interface) et traductions pour les textes écrits ici.
function curLang() {
  try { return (JSON.parse(localStorage.getItem('dentsu_cek_v20') || '{}') || {}).lang || 'fr'; } catch (e) { return 'fr'; }
}
function L(key, vars) {
  const I = window.DENTSU_I18N || {};
  const dict = I[curLang()] || I.fr || {};
  let v = dict[key];
  if (v == null) v = (I.fr || {})[key];
  if (v == null) return key;
  if (vars && typeof v === 'string') v = v.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
  return v;
}
// Nom de pays affiché dans la langue de l'app (repli : nom français de COUNTRIES).
function countryName(iso, fallback) {
  try {
    if (typeof Intl !== 'undefined' && Intl.DisplayNames) {
      const n = new Intl.DisplayNames([curLang()], { type: 'region' }).of(iso);
      if (n && n !== iso) return n;
    }
  } catch (e) {}
  return fallback;
}
// Message « hors ligne » dans la langue choisie.
function offlineMessage() { return L('offline.check'); }

// ---------------- input handling ----------------
const onlyDigits = (el, max) => {
  el.addEventListener('input', () => {
    el.value = el.value.replace(/\D/g, '').slice(0, max);
    refreshState();
  });
};
onlyDigits(ccEl, 4);
onlyDigits(numEl, 14);

numEl.addEventListener('focus', () => phoneRow.classList.add('focus'));
numEl.addEventListener('blur', () => phoneRow.classList.remove('focus'));
ccEl.addEventListener('focus', () => phoneRow.classList.add('focus'));
ccEl.addEventListener('blur', () => phoneRow.classList.remove('focus'));

numEl.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') { e.preventDefault(); startCheck(); }
});

function refreshState() {
  const ok = ccEl.value.length >= 1 && ccEl.value.length <= 4 && numEl.value.length >= 6;
  checkBtn.classList.toggle('ready', ok);
  return ok;
}

// ---------------- check engine ----------------
// L'app appelle son propre service de vérification : /api/check?number=<chiffres>.
// Ce service (src/worker.js) lit la page officielle https://wa.me/<numéro> avec un agent
// mobile Android — le seul cas où WhatsApp renvoie le marqueur "wame_code" (présent =
// numéro enregistré, absent = numéro inexistant ou banni).
// CHECK_API : endpoint externe optionnel, appelé CHECK_API + "<chiffres>".
// Service de vérification : sur le domaine Vercel on appelle /api/check en relatif ;
// depuis n'importe quel autre hébergement (GitHub Pages, aperçu, fichier local) on appelle
// la fonction Vercel en absolu (CORS ouvert), pour que toutes les copies fonctionnent.
const VERCEL_HOST = 'dentsu-cek-ban.vercel.app';
const VERCEL_ORIGIN = 'https://dentsu-cek-ban.vercel.app/';
// 1) service du domaine courant (relatif) ; 2) repli sur le domaine officiel si le 1er échoue.
const LOCAL_API = 'api/check?number=';
const REMOTE_API = VERCEL_ORIGIN + 'api/check?number=';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchWithTimeout(url, ms) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try {
    return await fetch(url, { cache: 'no-store', signal: ctl.signal });
  } finally {
    clearTimeout(t);
  }
}

function stateFromJson(data) {
  if (!data || typeof data !== 'object') return 'unknown';
  if (typeof data.registered === 'boolean') return data.registered ? 'active' : 'banned';
  if (typeof data.banned === 'boolean') return data.banned ? 'banned' : 'active';
  if (typeof data.exists === 'boolean') return data.exists ? 'active' : 'banned';
  if (typeof data.active === 'boolean') return data.active ? 'active' : 'banned';
  if (typeof data.status === 'string') {
    const s = data.status.toLowerCase();
    if (/ban|not.?reg|inactive|off/.test(s)) return 'banned';
    if (/active|ok|valid|exist|register/.test(s)) return 'active';
  }
  return 'unknown';
}

async function realCheck(full) {
  const endpoints = [];
  if (CHECK_API) endpoints.push({ name: 'api', url: CHECK_API + encodeURIComponent(full) });
  endpoints.push({ name: 'service', url: LOCAL_API + encodeURIComponent(full) });
  if (REMOTE_API !== LOCAL_API) endpoints.push({ name: 'service+', url: REMOTE_API + encodeURIComponent(full) });

  const errors = [];
  for (const ep of endpoints) {
    try {
      const res = await fetchWithTimeout(ep.url, 15000);
      if (!res.ok) { errors.push(ep.name + ' HTTP ' + res.status); continue; }
      const data = await res.json();
      if (data && data.ok === false) { errors.push(ep.name + ' : ' + (data.error || 'erreur')); continue; }
      const state = stateFromJson(data);
      if (state === 'unknown') { errors.push(ep.name + ' réponse inexploitable'); continue; }
      return { state, live: true, source: (data && data.source) || ep.name };
    } catch (e) {
      errors.push(ep.name + (e && e.name === 'AbortError' ? ' délai dépassé' : ' injoignable'));
    }
  }
  throw new Error(errors.join(' · '));
}

async function startCheck() {
  // Compte obligatoire : sans compte vérifié (code WhatsApp), impossible de vérifier un numéro.
  if (window.DentsuApp && !window.DentsuApp.isVerified()) {
    window.DentsuApp.openLogin();
    return;
  }
  // La vérification interroge le service en ligne : sans réseau, on prévient tout de suite
  // (l'app reste consultable hors ligne : Home, BAN WHATSAPP, Rewards, Setting, langues, thème).
  if (navigator.onLine === false) { toast(offlineMessage()); return; }
  const cc = ccEl.value.replace(/\D/g, '');
  let rest = numEl.value.replace(/\D/g, '');
  // Si l'utilisateur a tapé le numéro au format international (ex. 242 06 514 1056)
  // ou avec 00 devant, on retire l'indicatif en double pour éviter un faux « non enregistré ».
  if (rest.startsWith('00' + cc) && rest.length - cc.length - 2 >= 6) rest = rest.slice(2 + cc.length);
  else if (rest.startsWith(cc) && rest.length - cc.length >= 6) rest = rest.slice(cc.length);
  if (!cc || cc.length > 4) return toast(L('chk.badCc'));
  if (rest.length < 6) return toast(L('chk.badNum'));
  const full = cc + rest;
  if (full.length > 15) return toast(L('chk.tooLong'));

  const info = splitCountry(full).info;
  const shown = prettyNumber(cc, rest);

  // --- scanning screen ---
  scanTarget.textContent = '+' + full;
  logEl.innerHTML = '';
  barFill.style.width = '0%';
  scanEl.hidden = false;

  const logSrc = L('chk.log');
  const lines = (Array.isArray(logSrc) ? logSrc : []).map((txt, i) => [
    String(txt).replace('{full}', full).replace('{cc}', cc),
    (i === 1 || i === logSrc.length - 1) ? 'ok' : '',
  ]);
  for (let i = 0; i < lines.length; i++) {
    const d = document.createElement('div');
    d.className = lines[i][1];
    d.textContent = '> ' + lines[i][0];
    logEl.appendChild(d);
    logEl.scrollTop = logEl.scrollHeight;
    barFill.style.width = Math.round(((i + 1) / lines.length) * 100) + '%';
    await sleep(520 + Math.random() * 240);
  }

  let outcome;
  try {
    outcome = await realCheck(full);
  } catch (e) {
    outcome = {
      state: 'unknown',
      live: false,
      note: L('res.noteFail') + ' ' + e.message,
    };
  }

  scanEl.hidden = true;
  showResult({ full, cc, rest, info, shown, outcome });
}

function showResult({ full, cc, rest, info, shown, outcome }) {
  const badge = $('resBadge');
  badge.textContent = outcome.live ? L('res.live') : L('res.fail');
  badge.classList.toggle('live', outcome.live);

  $('resNumber').textContent = shown;
  $('resCountry').textContent = info ? `${flagEmoji(info[0])} ${countryName(info[0], info[1])} (+${cc})` : L('res.countryCode', { cc });

  const st = $('resStatus');
  const txt = $('resStatusText');
  st.classList.remove('banned', 'active', 'unknown');
  st.classList.add(outcome.state);
  txt.textContent =
    outcome.state === 'active' ? L('res.active') :
    outcome.state === 'banned' ? L('res.banned') :
    L('res.unknown');

  let noteTxt = outcome.note || '';
  if (!noteTxt && outcome.source === 'bot') {
    // Vérifié directement auprès de WhatsApp via un appareil bot connecté.
    noteTxt = outcome.state === 'active' ? L('res.noteActiveBot') : L('res.noteBannedBot');
  }
  const LIVE_NOTE = { active: L('res.noteActive'), banned: L('res.noteBanned') };
  $('resNote').textContent = noteTxt || LIVE_NOTE[outcome.state] || '';

  // Conseil de déban uniquement quand le numéro est banni / non enregistré
  $('resAdvice').hidden = outcome.state !== 'banned';
  // Le résultat reste affiché jusqu'à ce que l'utilisateur appuie sur « Retour »
  try { history.pushState({ view: 'result' }, ''); } catch {}
  $('waLink').href = 'https://wa.me/' + full;
  $('copyBtn').onclick = async () => {
    try {
      await navigator.clipboard.writeText('+' + full);
      toast(L('res.copied'));
    } catch {
      toast(L('res.copyFail'));
    }
  };

  resultEl.hidden = false;
}

function closeResult() {
  resultEl.hidden = true;
  scanEl.hidden = true;
  try { numEl.focus(); numEl.select(); } catch {}
  try { if (history.state && history.state.view === 'result') history.back(); } catch {}
}

$('againBtn').onclick = () => { closeResult(); };

// Bouton « retour » du téléphone : ferme le résultat au lieu de quitter l'app
window.addEventListener('popstate', () => {
  if (!resultEl.hidden) {
    resultEl.hidden = true;
    scanEl.hidden = true;
  }
});

checkBtn.addEventListener('click', () => { startCheck(); });

// ---------------- menu / about ----------------
const menu = $('menu');
$('menuBtn').onclick = (e) => {
  e.stopPropagation();
  menu.hidden = !menu.hidden;
};
document.addEventListener('click', (e) => {
  if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true;
});
$('aboutBtn').onclick = () => {
  menu.hidden = true;
  $('aboutMode').innerHTML = L('about2.mode');
  $('about').hidden = false;
};
$('aboutClose').onclick = () => { $('about').hidden = true; };

$('supportBtn').onclick = () => {
  menu.hidden = true;
  $('support').hidden = false;
};
$('supportClose').onclick = () => { $('support').hidden = true; };

// ---------------- PWA ----------------
// L'invite d'installation native (fenêtre Chrome « Installer / Annuler ») est capturée
// dès le <head> dans window.__installPrompt ; on la récupère ici.
window.addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  window.__installPrompt = e;
});
window.addEventListener('appinstalled', () => {
  window.__installPrompt = null;
  toast(L('toast.installed'));
});

// Mise à jour automatique : dès qu'une nouvelle version est en ligne, l'app se recharge
if ('serviceWorker' in navigator) {
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });
  window.addEventListener('load', async () => {
    try {
      const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
      const checkUpdate = () => reg.update().catch(() => {});
      checkUpdate();
      setInterval(checkUpdate, 30 * 60 * 1000);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') checkUpdate();
      });
    } catch (e) { /* pas de service worker : l'app marche quand même */ }
  });
}

// ---------------- écran de lancement "WELCOME..." ----------------
(function introSequence() {
  // ui-i18n.js est chargé après app.js : l'intro démarre seulement quand la page est prête,
  // sinon les textes (L('intro.steps')) seraient vides.
  function boot() {
  const intro = $('intro');
  if (!intro) return;
  // Tout premier lancement : l'écran de choix de la langue passe avant l'intro.
  try {
    const st = JSON.parse(localStorage.getItem('dentsu_cek_v20') || '{}') || {};
    // V20.8.6 : intro vue une seule fois -> lancements suivants instantanés, comme une vraie appli.
    if (st.introSeen === true) { intro.hidden = true; document.documentElement.classList.add('intro-seen'); return; }
    if (st.langChosen !== true) { intro.hidden = true; return; }
    intro.hidden = false;
  } catch (e) { intro.hidden = false; }
  const lineEl = $('introLine');
  const subEl = $('introSub');
  const barEl = $('introBar');
  const hintEl = $('introHint');

  // La vibration n'est autorisée par le navigateur qu'après un premier toucher sur la page.
  const buzz = (p) => {
    try {
      if (navigator.vibrate && navigator.userActivation && navigator.userActivation.hasBeenActive) navigator.vibrate(p);
    } catch (e) {}
  };

  // Textes de l'intro dans la langue choisie (repli français si la traduction manque).
  const introTxt = L('intro.steps');
  const introAt = (k) => (Array.isArray(introTxt) && introTxt[k]) || ['', ''];
  const steps = [
    { line: introAt(0)[0], cls: '',     sub: introAt(0)[1], bar: 12,  wait: 340,  buzz: 20 },
    { line: introAt(1)[0], cls: 'red',  sub: introAt(1)[1], bar: 34,  wait: 380, buzz: [30, 40, 60] },
    { line: introAt(2)[0], cls: 'blue', sub: introAt(2)[1], bar: 58,  wait: 360,  buzz: [40, 30, 80] },
    { line: introAt(3)[0], cls: '',     sub: introAt(3)[1], bar: 82,  wait: 320,  buzz: 30 },
    { line: introAt(4)[0], cls: 'red',  sub: introAt(4)[1], bar: 100, wait: 280,  buzz: [60, 40, 120] },
  ];
  if (hintEl) hintEl.textContent = L('intro.hint');

  let i = 0;
  let finished = false;
  const timers = [];
  const later = (fn, ms) => timers.push(setTimeout(fn, ms));

  function show(k) {
    const s = steps[k];
    lineEl.textContent = s.line;
    lineEl.className = 'intro-line' + (s.cls ? ' ' + s.cls : '');
    subEl.textContent = s.sub;
    barEl.style.width = s.bar + '%';
    buzz(s.buzz);
  }

  function finish() {
    if (finished) return;
    finished = true;
    timers.forEach(clearTimeout);
    try {
      const st = JSON.parse(localStorage.getItem('dentsu_cek_v20') || '{}') || {};
      st.introSeen = true;
      localStorage.setItem('dentsu_cek_v20', JSON.stringify(st));
    } catch (e) {}
    intro.classList.add('gone');
    buzz(15);
    setTimeout(() => { intro.hidden = true; }, 520);
  }

  // Un toucher, un clic ou une touche passe l'intro immédiatement (même au tout début).
  function skip() { finish(); }

  const started = Date.now();
  show(0);
  for (let k = 1; k < steps.length; k++) {
    later(() => { if (finished) return; i = k; show(k); }, steps.slice(0, k).reduce((a, s) => a + s.wait, 0));
  }
  const total = steps.reduce((a, s) => a + s.wait, 0);
  later(finish, total + 200);

  intro.addEventListener('click', skip);
  intro.addEventListener('touchend', skip, { passive: true });
  window.addEventListener('keydown', skip);
  if (hintEl) later(() => { hintEl.style.opacity = '.75'; }, 700);
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();

// ---------------- version, mise à jour en ligne, support dev, premium ----------------
const APP_VERSION = 'V20.10.2';
const DEV_WHATSAPP = 'https://wa.me/242065141056'; // dentsu'project — numéro officiel du projet

// La version n'est écrite qu'ici (et dans sw.js) : tout élément [data-ver] l'affiche.
function paintVersions() {
  document.querySelectorAll('[data-ver]').forEach((el) => { el.textContent = APP_VERSION; });
}
paintVersions();

$('devSupportBtn').onclick = () => {
  window.open(DEV_WHATSAPP, '_blank', 'noopener');
};

// Lit la version publiée en ligne : le service worker porte la version dans son cache.
async function fetchOnlineVersion() {
  const bust = '?t=' + Date.now() + Math.round(Math.random() * 1e6);
  // Le sw.js du domaine courant d'abord, puis celui du domaine officiel (copies hébergées ailleurs).
  const urls = ['sw.js' + bust];
  if (location.origin !== VERCEL_ORIGIN.replace(/\/$/, '')) urls.push(VERCEL_ORIGIN + 'sw.js' + bust);
  let lastErr = null;
  for (const url of urls) {
    try {
      const res = await fetchWithTimeout(url, 12000);
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const txt = await res.text();
      const m = txt.match(/CACHE\s*=\s*['"]dentsu-cek-([^'"]+)['"]/);
      if (!m) throw new Error('version illisible');
      return m[1].trim();
    } catch (e) { lastErr = e; }
  }
  throw lastErr || new Error('hors ligne');
}

let updateFound = false;
async function checkOnlineUpdate() {
  const btn = $('updateBtn');
  if (btn.classList.contains('busy')) return;
  btn.classList.add('busy');
  const started = Date.now();
  let online = null, err = false;
  try { online = await fetchOnlineVersion(); } catch (e) { err = true; }
  // petite animation de chargement d'au moins 600 ms
  const rest = Math.max(0, 650 - (Date.now() - started));
  setTimeout(() => {
    btn.classList.remove('busy');
    if (err || !online) { toast(L('upd.fail')); return; }
    if (online !== APP_VERSION) {
      updateFound = true;
      btn.classList.add('is-new');
      $('updCur').textContent = APP_VERSION;
      $('updNew').textContent = online;
      $('update').hidden = false;
    } else {
      btn.classList.remove('is-new');
      updateFound = false;
      toast(L('upd.upToDate', { v: APP_VERSION }));
    }
  }, rest);
}

async function applyUpdate() {
  const go = $('updGo');
  go.disabled = true;
  go.textContent = L('upd.doing');
  try {
    if ('serviceWorker' in navigator) {
      const regs = await navigator.serviceWorker.getRegistrations();
      await Promise.all(regs.map((r) => Promise.race([
        r.update().catch(() => {}),
        new Promise((res) => setTimeout(res, 2500)),
      ])));
    }
    if ('caches' in window) {
      const keys = await caches.keys();
      await Promise.all(keys.map((k) => caches.delete(k)));
    }
  } catch (e) { /* on recharge quand même */ }
  // Recharge avec un paramètre anti-cache pour être sûr de récupérer la nouvelle version.
  try {
    const u = new URL(location.href);
    u.searchParams.set('_v', String(Date.now()));
    location.replace(u.toString());
  } catch (e) { location.reload(); }
}

$('updateBtn').onclick = checkOnlineUpdate;
$('updGo').onclick = applyUpdate;
$('updLater').onclick = () => { $('update').hidden = true; };

// ---------------- Download app : invite d'installation native de Chrome ----------------
(function downloadAppFlow() {
  const isStandalone = () =>
    (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || navigator.standalone === true;

  async function downloadApp() {
    menu.hidden = true;
    const prompt = window.__installPrompt;
    if (prompt) {
      try {
        prompt.prompt();                                   // fenêtre système : Installer / Annuler
        const choice = await prompt.userChoice;
        window.__installPrompt = null;
        toast(choice && choice.outcome === 'accepted' ? L('toast.installing') : L('toast.installCancel'));
      } catch (e) { toast(L('toast.installUnavailable')); }
      return;
    }
    if (isStandalone()) return toast(L('toast.installAlready'));
    toast(L('toast.installNotReady'));
  }

  $('downloadBtn').onclick = downloadApp;
})();
