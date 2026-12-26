/* dentsu_cek V20 — interface applicative (chargée après app.js)
 *
 *  - barre du bas HOME / BAN WHATSAPP / REWARDS / SETTING
 *  - BAN WHATSAPP : page dédiée (numéro + bouton BAN) + animation simulée
 *  - mode hors ligne : bandeau d'information quand le réseau manque
 *  - Rewards : solde de pièces, check-in quotidien 7 jours, vidéo bonus (+50 / jour)
 *  - Setting : actions rapides (Mise à jour, Dev support, BAN WHATSAPP), sous-pages
 *  - Login local, thème clair/sombre, notifications, 4 langues (fr, en, ar RTL, es)
 *  - BAN WHATSAPP 🩸 débloqué avec 500 pièces
 */
(function () {
  'use strict';

  const $ = (id) => document.getElementById(id);
  const APP_VERSION = 'V20.10.2';

  /* ===================== Configuration ===================== */
  // « Watch a video (+50) » : lien de la vidéo bonus, récompense à la fin de la lecture.
  const REWARD_VIDEO_URL = 'https://files.catbox.moe/nr9siz.mp4';
  const VIDEO_REWARD = 50;            // pièces par vidéo
  const VIDEO_DAILY_MAX = 3;           // vidéos bonus par jour

  const CHECKIN_REWARDS = [20, 25, 30, 35, 45, 60, 100];
  const BAN_PRICE = 500;
  const BAN_PACK = 3;                  // bannissements par recharge de 500 pièces
  const ALVA_CODE = 'alvam888';        // code de sécurité : « dev app piece » + méthode premium BAN
  const DEV_PIECE_CODE = ALVA_CODE;
  const DEV_PIECE_GAIN = 500;          // pièces ajoutées à chaque clic sur « get piece »
  const TG_BOT_URL = 'https://t.me/dentsu_project_bot'; // discussion Telegram du bot (revoir le code)
  const OWNER_NUMBER = '242065141056'; // dentsu'project — numéro officiel du projet
  const DEV_WHATSAPP = 'https://wa.me/' + OWNER_NUMBER;
  const DEV_CHANNEL = 'https://whatsapp.com/channel/0029VbCIxciCsU9YqWtYas0g';
  const SHARE_URL = 'https://www.mediafire.com/file/ycpsqbe3fqqhlc8/%E2%98%99_%F0%9D%90%B9%F0%9D%91%9F%F0%9D%91%92%F0%9D%91%9F_%F0%9D%90%B4%F0%9D%91%9D%F0%9D%91%98_%F0%9D%90%B5%F0%9D%91%8E%F0%9D%91%9B_%F0%9D%91%8A%E2%84%8E%F0%9D%91%8E%F0%9D%91%A1%F0%9D%91%A0%F0%9D%91%8E%F0%9D%91%9D%F0%9D%91%9D_.apk/file';

  const LANG_NAMES = {
    fr: { flag: '🇫🇷', label: 'Français' },
    en: { flag: '🇬🇧', label: 'English' },
    pt: { flag: '🇧🇷', label: 'Português' },
    es: { flag: '🇪🇸', label: 'Español' },
    id: { flag: '🇮🇩', label: 'Bahasa Indonesia' },
    de: { flag: '🇩🇪', label: 'Deutsch' },
    ht: { flag: '🇭🇹', label: 'Kreyòl ayisyen' },
    ur: { flag: '🇵🇰', label: 'اردو' },
    ja: { flag: '🇯🇵', label: '日本語' },
    ln: { flag: '🇨🇬', label: 'Lingála' },
  };

  /* ===================== État local ===================== */
  const STORE_KEY = 'dentsu_cek_v20';
  const DEFAULTS = {
    coins: 0, streak: 0, lastCheckin: '', videoDate: '', videoCount: 0,
    lang: 'fr', theme: 'dark', notif: false, user: null,
    langChosen: false, banCredits: 0, bcastSeen: '',
  };
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) {} },
  };
  function loadState() {
    let saved = {};
    try { saved = JSON.parse(store.get(STORE_KEY) || '{}') || {}; } catch (e) { saved = {}; }
    const st = Object.assign({}, DEFAULTS, saved);
    // Migration : les sauvegardes d'avant la V20.2 n'avaient que `lastVideo` (1 vidéo/jour).
    if (saved && !saved.videoDate && saved.lastVideo) { st.videoDate = saved.lastVideo; st.videoCount = 1; }
    st.videoCount = Math.max(0, Math.min(VIDEO_DAILY_MAX, Number(st.videoCount) || 0));
    // V20.5.0 : crédits de bannissement (0 à 3) et écran de langue déjà vu ou non.
    st.langChosen = st.langChosen === true;
    st.banCredits = Math.max(0, Math.min(BAN_PACK, Math.floor(Number(st.banCredits) || 0)));
    return st;
  }
  let S = loadState();
  // « dev app piece » : déverrouillé pour la session seulement (jamais enregistré).
  let devUnlocked = false;
  function save() { store.set(STORE_KEY, JSON.stringify(S)); }

  /* ===================== Dates ===================== */
  const pad2 = (n) => (n < 10 ? '0' : '') + n;
  const dstr = (d) => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  const today = () => dstr(new Date());
  const yesterday = () => { const d = new Date(); d.setDate(d.getDate() - 1); return dstr(d); };

  /* ===================== i18n ===================== */
  const I18N = window.DENTSU_I18N || { fr: {} };
  let LANG = I18N[S.lang] ? S.lang : 'fr';

  function t(key, vars) {
    const dict = I18N[LANG] || I18N.fr || {};
    let s = dict[key];
    // Langues partielles (pt, ru, hi, zh, sw, ln…) : repli sur l'anglais puis le français.
    if (s == null && I18N.en) s = I18N.en[key];
    if (s == null) s = (I18N.fr || {})[key];
    if (s == null) return key;
    if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? String(vars[k]) : m));
    return s;
  }

  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  /* ===================== Compte vérifié (code par WhatsApp) =====================
   * Le code à 6 chiffres est créé et contrôlé côté serveur (routes Vercel
   * /api/send-code et /api/verify-code → bot Railway). L'app ne reçoit jamais
   * le code, elle envoie seulement celui que l'utilisateur a saisi. */
  function isVerified() {
    return !!(S.user && S.user.verified === true && S.user.phone);
  }

  // POST JSON vers une route locale de l'app ; ne lève jamais d'erreur.
  function apiPost(path, payload) {
    return fetch(path, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload || {}),
    }).then((res) => res.json().catch(() => null).then((data) => {
      if (data && typeof data === 'object') return data;
      return { ok: false, error: res.ok ? 'bad_response' : ('http_' + res.status) };
    })).catch(() => ({ ok: false, error: 'network' }));
  }

  function sendErrText(r) {
    const e = r && r.error;
    if (e === 'rate_limited') return t('acc.errRate', { n: (r && r.retryAfter != null) ? r.retryAfter : 60 });
    if (e === 'not_on_whatsapp') return t('acc.errNoWa');
    if (e === 'bad_phone') return t('acc.errPhone');
    if (e === 'wa_offline' || e === 'send_failed' || e === 'tg_send_failed' || e === 'busy' || e === 'timeout') return t('acc.errOffline');
    if (e === 'offline' || e === 'network' || e === 'bot_unreachable' || e === 'bot_timeout' || e === 'unauthorized') return t('acc.errOffline');
    if (e === 'service_not_configured' || e === 'telegram_unavailable' || e === 'bad_response' || /^http_/.test(String(e))) return t('acc.errService');
    return t('acc.errGeneric');
  }

  // Lien « Démarrer » Telegram : uniquement https://t.me/<bot>?start=<jeton>.
  // Le lien n'est jamais affiché en texte, il sert d'attribut href à un bouton.
  function isTgUrl(u) {
    return typeof u === 'string' && /^https:\/\/t\.me\/[A-Za-z0-9_]{3,64}\?start=[A-Za-z0-9_-]{1,64}$/.test(u);
  }

  function verifyErrText(r) {
    const e = r && r.error;
    if (e === 'bad_code') return t('acc.errBadCode', { n: r.attemptsLeft != null ? r.attemptsLeft : 0 });
    if (e === 'too_many_attempts') return t('acc.errTooMany');
    if (e === 'expired') return t('acc.errExpired');
    if (e === 'no_code') return t('acc.errNoCode');
    if (e === 'bad_code_format') return t('acc.errFormat');
    if (e === 'bad_phone') return t('acc.errPhone');
    if (e === 'offline' || e === 'network' || e === 'bot_unreachable' || e === 'bot_timeout' || e === 'timeout') return t('acc.errOffline');
    if (e === 'service_not_configured' || e === 'bad_response' || /^http_/.test(String(e))) return t('acc.errService');
    return t('acc.errGeneric');
  }

  // Toute action sensible passe par ici : sans compte vérifié, on ouvre la création de compte.
  function requireAccount() {
    if (isVerified()) return true;
    notify(t('acc.needToast'));
    openSheet('login', { back: false });
    return false;
  }

  // Copie un texte dans le presse-papiers (avec repli pour les navigateurs sans Clipboard API :
  // WebView Android/Facebook, vieux Chrome, iOS).
  function copyText(text) {
    const legacyCopy = () => {
      let ta = null;
      let ok = false;
      try {
        ta = document.createElement('textarea');
        ta.value = text;
        ta.setAttribute('aria-hidden', 'true');
        // iOS Safari : il faut un champ éditable + une sélection de plage pour que « copier » passe.
        ta.contentEditable = 'true';
        ta.readOnly = false;
        ta.style.cssText = 'position:fixed;top:0;left:0;width:1px;height:1px;padding:0;border:0;outline:0;font-size:16px;opacity:0.01;background:transparent;';
        document.body.appendChild(ta);
        try { ta.focus(); } catch (e) {}
        try {
          const range = document.createRange();
          range.selectNodeContents(ta);
          const sel = window.getSelection();
          if (sel) { sel.removeAllRanges(); sel.addRange(range); }
        } catch (e) {}
        try { ta.setSelectionRange(0, String(text).length); } catch (e) {}
        ok = document.execCommand('copy');
      } catch (e) { ok = false; }
      try { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); } catch (e) {}
      return ok;
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      try {
        return navigator.clipboard.writeText(text).then(() => true).catch(() => legacyCopy());
      } catch (e) { /* API refusée : repli */ }
    }
    return Promise.resolve(legacyCopy());
  }

  // Extrait un code à 6 chiffres d’un texte collé (ex. « Ton code : 123456 »).
  function extractAccCode(txt) {
    const s = String(txt || '');
    const m = s.match(/(?:^|\D)(\d{6})(?:\D|$)/);
    if (m) return m[1];
    const d = s.replace(/\D/g, '');
    return d.length === 6 ? d : '';
  }

  // Au retour dans l’app (après avoir copié le code dans Telegram), on tente de coller
  // automatiquement le code si le navigateur autorise la lecture du presse-papiers.
  let accAutoPasteBusy = false;
  function autoPasteAccCode() {
    if (accAutoPasteBusy || document.visibilityState === 'hidden') return;
    if (currentSheet !== 'login' || !sheetOpts || sheetOpts.step !== 'code') return;
    const codeEl = $('accCode');
    if (!codeEl || codeEl.value) return;
    if (!(navigator.clipboard && navigator.clipboard.readText)) return;
    accAutoPasteBusy = true;
    navigator.clipboard.readText().then((txt) => {
      accAutoPasteBusy = false;
      if (document.visibilityState === 'hidden' || currentSheet !== 'login' || !sheetOpts || sheetOpts.step !== 'code') return;
      const el = $('accCode');
      if (!el || el.value) return;
      const code = extractAccCode(txt);
      if (!code) return;
      el.value = code;
      const err = $('accErr');
      if (err) err.textContent = '';
      try { el.dispatchEvent(new Event('input', { bubbles: true })); } catch (e) {}
      notify(t('acc.autoPasted'));
    }).catch(() => { accAutoPasteBusy = false; });
  }

  /* ===================== Icônes (SVG monochromes) ===================== */
  const svg = (inner, fill) => '<svg viewBox="0 0 24 24" width="20" height="20" fill="' + (fill ? 'currentColor' : 'none') +
    '" stroke="' + (fill ? 'none' : 'currentColor') + '" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">' + inner + '</svg>';
  const IC = {
    user: svg('<circle cx="12" cy="8" r="3.6"/><path d="M4.6 20c.8-3.6 3.6-5.6 7.4-5.6s6.6 2 7.4 5.6"/>'),
    plus: svg('<path d="M12 5v14M5 12h14"/>'),
    chev: svg('<path d="m9 5 7 7-7 7"/>'),
    back: svg('<path d="m15 5-7 7 7 7"/>'),
    close: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
    check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
    globe: svg('<circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><path d="M12 3c2.6 2.6 3.9 5.6 3.9 9s-1.3 6.4-3.9 9c-2.6-2.6-3.9-5.6-3.9-9S9.4 5.6 12 3z"/>'),
    sun: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/>'),
    bell: svg('<path d="M6 16.5V11a6 6 0 1 1 12 0v5.5l1.6 2H4.4l1.6-2z"/><path d="M10 20.5a2.2 2.2 0 0 0 4 0"/>'),
    share: svg('<circle cx="18" cy="5.5" r="2.6"/><circle cx="6" cy="12" r="2.6"/><circle cx="18" cy="18.5" r="2.6"/><path d="m8.3 10.7 7.4-3.9M8.3 13.3l7.4 3.9"/>'),
    users: svg('<circle cx="9" cy="8.5" r="3.3"/><path d="M2.8 19.5c.6-3.2 3-5 6.2-5s5.6 1.8 6.2 5"/><circle cx="17" cy="9.5" r="2.5"/><path d="M16.6 14.6c2.4.2 4 1.7 4.6 4.4"/>'),
    headset: svg('<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="2.8" y="13" width="4" height="6.2" rx="1.8"/><rect x="17.2" y="13" width="4" height="6.2" rx="1.8"/><path d="M19.5 19.2a3 3 0 0 1-3 2.6H13"/>'),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.6 9.3a2.6 2.6 0 1 1 3.9 2.3c-.9.5-1.5 1-1.5 2"/><circle cx="12" cy="17" r=".6" fill="currentColor" stroke="none"/>'),
    lock: svg('<rect x="5" y="10.5" width="14" height="10" rx="2.4"/><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5"/><circle cx="12" cy="15.5" r="1.3"/>'),
    shield: svg('<path d="M12 3 5 6v5.5c0 4.4 2.9 7.8 7 9.5 4.1-1.7 7-5.1 7-9.5V6l-7-3z"/><path d="m9 12 2.2 2.2L15.2 10"/>'),
    refresh: svg('<path d="M20 12a8 8 0 1 1-2.4-5.7"/><path d="M20 4v5h-5"/>'),
    tag: svg('<path d="M11.5 3.5H20v8.5l-8.6 8.6a1.6 1.6 0 0 1-2.3 0L4.4 15.9a1.6 1.6 0 0 1 0-2.3l7.1-10.1z"/><circle cx="16" cy="8" r="1.4"/>'),
    info: svg('<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5"/><circle cx="12" cy="7.8" r=".7" fill="currentColor" stroke="none"/>'),
    message: svg('<path d="M4 5.5h16v11.2H9.6L5.4 20v-3.3H4z" transform="translate(0 .6)"/><path d="M8.2 9.6h7.6M8.2 12.6h5"/>'),
    tg: svg('<path d="M20.6 4.1 3.5 10.7c-.9.4-.8 1.6.1 1.8l4.6 1.4 1.7 5.1c.2.7 1.1.8 1.5.2l2.3-3 4.4 3.2c.6.4 1.4.1 1.6-.6l2-13.4c.1-.9-.7-1.6-1.6-1.3z"/><path d="m8.2 13.9 9.8-7.2"/>'),
    video: svg('<rect x="3" y="6" width="13" height="12" rx="2.4"/><path d="m16 10.4 5-2.8v8.8l-5-2.8z"/>'),
    crown: svg('<path d="M3.5 18h17l-1.5-8.6-4.2 3.8L12 6.6l-2.8 6.6-4.2-3.8z"/><path d="M5 20.6h14"/>', true),
    key: svg('<circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M15.5 7.5l3 3M13 10l2 2"/>'),
    doc: svg('<path d="M7 3.5h7l4 4V20.5H7z"/><path d="M14 3.5v4h4M10 12h4.5M10 15.5h4.5"/>'),
    heart: svg('<path d="M12 20s-7.2-4.4-7.2-9.6A4.2 4.2 0 0 1 12 7.7a4.2 4.2 0 0 1 7.2 2.7C19.2 15.6 12 20 12 20z"/>'),
    wa: '<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true" focusable="false"><path d="M12 2.2a9.7 9.7 0 0 0-8.4 14.6L2.3 21.8l5.2-1.3A9.7 9.7 0 1 0 12 2.2zm0 17.7c-1.5 0-3-.4-4.3-1.2l-.3-.2-3.1.8.8-3-.2-.3a8 8 0 1 1 7.1 3.9zm4.4-6c-.2-.1-1.4-.7-1.6-.8-.2-.1-.4-.1-.5.1-.2.2-.6.8-.8 1-.1.2-.3.2-.5.1a6.6 6.6 0 0 1-3.3-2.9c-.2-.4.2-.4.6-1.2.1-.2 0-.3 0-.4l-.7-1.7c-.2-.5-.4-.4-.5-.4h-.5c-.2 0-.5.1-.7.3-.2.2-.9.9-.9 2.1s.9 2.4 1 2.6c.1.2 1.8 2.8 4.4 3.9 1.6.7 2.3.7 3.1.6.5-.1 1.4-.6 1.6-1.1.2-.6.2-1 .1-1.1-.1-.1-.2-.2-.5-.3z"/></svg>',
  };

  function paintIcons(root) {
    (root || document).querySelectorAll('[data-icon]').forEach((el) => {
      const ico = IC[el.getAttribute('data-icon')];
      if (ico) el.innerHTML = ico;
    });
  }

  /* ===================== Toast ===================== */
  let toastTimer = null;
  function notify(msg) {
    const el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.hidden = true; }, 2400);
  }

  /* ===================== Pièces / Rewards ===================== */
  function bumpBalance() {
    const el = $('coinBal');
    if (!el) return;
    el.classList.remove('bump');
    void el.offsetWidth;
    el.classList.add('bump');
  }
  function addCoins(n) {
    S.coins = Math.max(0, Math.floor(S.coins + n));
    save();
    renderRewards();
    bumpBalance();
  }

  // Série en cours : les jours consécutifs se suivent tant que le dernier check-in
  // date d'aujourd'hui ou d'hier.
  function effStreak() {
    const lc = S.lastCheckin;
    return (lc === today() || lc === yesterday()) ? Math.max(0, S.streak || 0) : 0;
  }
  // Vidéos bonus restantes aujourd'hui (3 par jour, remises à zéro chaque jour).
  function videoLeft() {
    const d = today();
    if (S.videoDate !== d) { S.videoDate = d; S.videoCount = 0; save(); }
    return Math.max(0, VIDEO_DAILY_MAX - (Number(S.videoCount) || 0));
  }

  function renderRewards() {
    const claimed = S.lastCheckin === today();
    const eff = effStreak();
    const cur = claimed ? ((S.streak - 1) % 7) + 1 : (eff % 7) + 1;
    const rankKey = eff >= 30 ? 'platinum' : eff >= 14 ? 'gold' : eff >= 7 ? 'silver' : 'bronze';

    const bal = $('coinBal');
    if (bal) bal.textContent = String(S.coins);

    const rank = $('ciRank');
    if (rank) rank.textContent = t('ci.rank', { rank: t('rank.' + rankKey), d: cur });
    const streak = $('ciStreak');
    if (streak) streak.textContent = t('ci.streak', { n: eff });

    const days = $('ciDays');
    if (days) {
      let html = '';
      for (let i = 1; i <= 7; i++) {
        const done = claimed ? i <= cur : i < cur;
        const isToday = i === cur;
        const cls = isToday ? 'today' : done ? 'done' : (i > cur ? 'future' : '');
        html += '<div class="ci-day ' + cls + '">' +
          '<span>D' + i + '</span><b>+' + CHECKIN_REWARDS[i - 1] + '</b>' +
          '<span class="ci-dot" aria-hidden="true"></span></div>';
      }
      days.innerHTML = html;
    }

    const btn = $('claimBtn');
    if (btn) {
      if (claimed) {
        btn.disabled = true;
        btn.classList.remove('ready');
        btn.textContent = t('ci.comeBack');
      } else {
        btn.disabled = false;
        btn.classList.add('ready');
        btn.textContent = t('ci.claim', { n: CHECKIN_REWARDS[cur - 1] });
      }
    }

    const vbtn = $('videoDoubleBtn');
    if (vbtn) {
      const left = videoLeft();
      if (left <= 0) {
        vbtn.disabled = true;
        vbtn.setAttribute('aria-disabled', 'true');
        vbtn.textContent = t('video.doneBtn');
      } else {
        vbtn.disabled = false;
        vbtn.removeAttribute('aria-disabled');
        vbtn.innerHTML = '<span class="vid-ico" aria-hidden="true">' + IC.video + '</span><span>' + esc(t('video.btn')) + ' · ' + left + '/' + VIDEO_DAILY_MAX + '</span>';
      }
    }

    const foot = $('earnFoot');
    if (foot) foot.textContent = t('rw.foot');

    updateTabAccess();
  }

  // L'onglet BAN WHATSAPP est toujours visible. La page n'est accessible qu'avec un compte
  // vérifié ; le bouton BANNIR refuse ensuite tant qu'il n'y a ni crédit ni 500 pièces.
  function banUsable() {
    return S.banCredits > 0;
  }

  function renderBanBadge() {
    const b = $('banWaBadge');
    if (b) b.textContent = S.banCredits > 0 ? t('banx.leftN', { n: S.banCredits }) : (BAN_PRICE + ' 🪙');
    const leftCount = $('banLeftCount');
    if (leftCount) leftCount.textContent = t('banx.leftN', { n: S.banCredits });
    const lockNote = $('banLockNote');
    if (lockNote) lockNote.hidden = banUsable();
  }

  function updateTabAccess() {
    renderBanBadge();
  }

  function claimDaily() {
    if (!requireAccount()) return;
    if (S.lastCheckin === today()) return;
    const nStreak = effStreak() + 1;
    const day = ((nStreak - 1) % 7) + 1;
    const gain = CHECKIN_REWARDS[day - 1];
    S.streak = nStreak;
    S.lastCheckin = today();
    S.coins += gain;
    save();
    renderRewards();
    bumpBalance();
    notify(t('coins.added', { n: gain }));
  }

  /* ===================== PAIR BOT (Mob-X-Ultra) =====================
   * Jumelage WhatsApp via un code à 8 caractères : numéro → préparation →
   * code → connecté. Tout passe par /api/pair (Vercel) qui relaie vers le
   * bot Mob-X-Ultra. L'identifiant de tentative est gardé dans le
   * navigateur pour reprendre le suivi après un retour en arrière. */
  let pairBusy = false;
  let pairTimer = null;
  let pairCodeRaw = '';
  let pairCooldownTimer = null;

  function pairEl(id) { return $(id); }

  function pairShow(view) {
    const map = { form: 'pairViewForm', pending: 'pairViewPending', code: 'pairViewCode', done: 'pairViewDone' };
    Object.keys(map).forEach((k) => { const el = pairEl(map[k]); if (el) el.hidden = k !== view; });
    const pill = pairEl('pairPill');
    const lbl = pairEl('pairPillLbl');
    if (pill && lbl) {
      pill.dataset.state = view === 'code' ? 'code' : view === 'done' ? 'connected' : view === 'pending' ? 'starting' : 'idle';
      lbl.textContent = t(view === 'code' ? 'pair.codeReady' : view === 'done' ? 'pair.connected' : view === 'pending' ? 'pair.prep' : 'pair.idle');
    }
  }

  function pairErr(msg) {
    const el = pairEl('pairErr');
    if (!el) return;
    el.textContent = msg || '';
    el.hidden = !msg;
  }

  function pairDigits() {
    const n = pairEl('pairNum');
    return n ? n.value.replace(/\D/g, '') : '';
  }

  function pairPretty(code) {
    const clean = String(code || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
    if (!clean) return '••••-••••';
    return clean.length > 4 ? clean.slice(0, 4) + '-' + clean.slice(4) : clean;
  }

  function pairStartCooldown() {
    const btn = pairEl('pairNew');
    const lbl = pairEl('pairNewLbl');
    if (!btn || !lbl) return;
    clearInterval(pairCooldownTimer);
    let left = 20;
    btn.disabled = true;
    lbl.textContent = t('pair.newIn', { n: left });
    pairCooldownTimer = setInterval(() => {
      left -= 1;
      if (left <= 0) {
        clearInterval(pairCooldownTimer);
        pairCooldownTimer = null;
        btn.disabled = false;
        lbl.textContent = t('pair.new');
        return;
      }
      lbl.textContent = t('pair.newIn', { n: left });
    }, 1000);
  }

  function stopPairPoll() {
    if (pairTimer) { clearTimeout(pairTimer); pairTimer = null; }
  }

  function pairRender(attempt) {
    if (!attempt) { pairShow(pairLocalDone() ? 'done' : 'form'); return; }
    if (attempt.connected || attempt.state === 'connected') {
      try { localStorage.setItem('dc-pair-done', '1'); } catch (e) {}
      pairSetAttempt('');
      pairCodeRaw = '';
      pairShow('done');
      stopPairPoll();
      notify(t('pair.doneToast'));
      return;
    }
    if (attempt.state === 'error') {
      pairSetAttempt('');
      pairShow('form');
      pairErr(t('pair.errGeneric'));
      stopPairPoll();
      return;
    }
    if (attempt.state === 'code' && attempt.code) {
      const raw = String(attempt.code).toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
      const out = pairEl('pairCodeOut');
      if (out) out.textContent = pairPretty(raw);
      if (raw !== pairCodeRaw) { pairCodeRaw = raw; pairStartCooldown(); }
      pairShow('code');
    } else {
      pairShow('pending');
    }
  }

  function pairLocalDone() {
    try { return localStorage.getItem('dc-pair-done') === '1'; } catch (e) { return false; }
  }

  function pairGetAttempt() {
    try { return localStorage.getItem('dc-pair-attempt') || ''; } catch (e) { return ''; }
  }
  function pairSetAttempt(id) {
    try {
      if (id) localStorage.setItem('dc-pair-attempt', id); else localStorage.removeItem('dc-pair-attempt');
    } catch (e) {}
  }

  function pairSchedule(delay) {
    stopPairPoll();
    pairTimer = setTimeout(pairPoll, typeof delay === 'number' ? delay : 1600);
  }

  function pairPoll() {
    const id = pairGetAttempt();
    if (!id) { pairSchedule(4000); return; }
    fetch('/api/pair?attempt=' + encodeURIComponent(id), { headers: { accept: 'application/json' }, cache: 'no-store' })
      .then((r) => r.json().catch(() => null))
      .then((data) => {
        if (data && data.ok) pairRender(data.status && data.status.attempt);
        pairSchedule();
      })
      .catch(() => pairSchedule(3500));
  }

  function pairRequest() {
    if (pairBusy) return;
    const num = pairDigits();
    if (num.length < 8 || num.length > 15) {
      pairErr(t('pair.badNum'));
      const input = pairEl('pairNum');
      if (input) input.focus();
      return;
    }
    pairBusy = true;
    pairErr('');
    try { localStorage.setItem('dc-pair-number', num); } catch (e) {}
    pairShow('pending');
    const go = pairEl('pairGo');
    const lbl = pairEl('pairGoLbl');
    if (go) go.disabled = true;
    if (lbl) lbl.textContent = t('pair.busy');
    apiPost('/api/pair', { number: num }).then((r) => {
      pairBusy = false;
      if (go) go.disabled = false;
      if (lbl) lbl.textContent = t('pair.go');
      if (r && r.ok && r.attempt && r.attempt.id) {
        pairSetAttempt(r.attempt.id);
        pairCodeRaw = '';
        pairRender(r.attempt);
        pairSchedule(1200);
      } else {
        pairShow('form');
        pairErr(r && r.error && r.error !== 'bad_phone' ? t('pair.errBot') : t('pair.errGeneric'));
        pairSchedule(2500);
      }
    });
  }

  function paintPairResume() {
    const input = pairEl('pairNum');
    if (input) {
      let saved = '';
      try { saved = localStorage.getItem('dc-pair-number') || ''; } catch (e) {}
      if (saved && !input.value) input.value = saved;
    }
    if (pairGetAttempt()) { pairSchedule(300); return; }
    pairShow(pairLocalDone() ? 'done' : 'form');
  }

  function bindPair() {
    const num = pairEl('pairNum');
    const go = pairEl('pairGo');
    if (num) {
      try { num.value = localStorage.getItem('dc-pair-number') || ''; } catch (e) {}
      num.addEventListener('input', () => {
        num.value = num.value.replace(/\D/g, '').slice(0, 15);
        pairErr('');
      });
      num.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); pairRequest(); } });
    }
    if (go) go.addEventListener('click', pairRequest);
    const copy = pairEl('pairCopy');
    if (copy) copy.addEventListener('click', () => {
      if (!pairCodeRaw) { notify(t('pair.noCode')); return; }
      copyText(pairCodeRaw).then((ok) => notify(t(ok ? 'pair.copied' : 'pair.copyFail')));
    });
    const nw = pairEl('pairNew');
    if (nw) nw.addEventListener('click', pairRequest);
    const again = pairEl('pairAgain');
    if (again) again.addEventListener('click', () => {
      try { localStorage.removeItem('dc-pair-done'); } catch (e) {}
      pairSetAttempt('');
      pairCodeRaw = '';
      pairShow('form');
      if (num) num.focus();
    });
  }


  /* BUG MENU (zone fermee — rien ne s'exécute) *
   * Interface fermée : AUCUNE commande ne s'exécute, rien n'est envoyé.
   * Clic sur une commande -> formulaire selon la cible (groupe / numéro / chaîne)
   * -> bouton EXÉCUTER -> animation puis mur premium. */
  const BUG_ICONS = {
    bulldozer: '<path d="M3 17h11l2-5h3l2 5"/><path d="M8 17V9h5l2 3"/><circle cx="7" cy="19" r="1.8"/><circle cx="17" cy="19" r="1.8"/><path d="M3 21h18"/>',
    crashinvisible: '<path d="M3 3l18 18"/><path d="M10.6 5.9A9.8 9.8 0 0 1 12 5c5 0 9 4.5 10 7a13.6 13.6 0 0 1-2.6 3.2M6.6 6.9C4.2 8.3 2.6 10.6 2 12c1 2.5 5 7 10 7 1.5 0 2.9-.4 4.1-1"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/>',
    freezerui: '<path d="M12 3v18M4.5 7l15 10M19.5 7l-15 10"/><path d="m9 5 3-2 3 2M9 19l3 2 3-2"/>',
    ioskiller: '<rect x="7" y="2.5" width="10" height="19" rx="3"/><path d="M11 18.5h2"/><path d="m9.5 7 5 5M14.5 7l-5 5"/>',
    nullhard: '<path d="M4 4h16v16H4z"/><path d="M5 5l14 14M19 5L5 19"/>',
    delayghost: '<path d="M12 4a8 8 0 1 1-5.6 2.3"/><path d="M6 3v4h4"/><path d="M12 8v4l3 2"/>',
    crashgc: '<path d="M12 3l9 16H3z"/><path d="M12 10v5M12 18.2v.1"/>',
    fcgc: '<path d="M5 20 12 4l7 16"/><path d="M8.2 14h7.6"/><path d="m10 10 4 4M14 10l-4 4"/>',
    bangc: '<path d="M12 3 5 6v5.5c0 4.4 2.9 7.8 7 9.5 4.1-1.7 7-5.1 7-9.5V6l-7-3z"/><path d="m9.3 9.5 5.4 5.4M14.7 9.5l-5.4 5.4"/>',
    killch: '<path d="M4 11.5v1l4 1 9 3.5v-10L8 10.5l-4 1z"/><path d="M8 13.5v4a2 2 0 0 0 4 0v-2.6"/><path d="m18 6 3 3M21 6l-3 3"/>',
    blockch: '<path d="M4 11v2l4 1 9 3.5v-10L8 10l-4 1z"/><circle cx="12" cy="12" r="9"/><path d="M18.5 5.5 5.5 18.5"/>'
  };
  function bugIcon(k) {
    const key = String(k || '').replace(/-/g, '');
    return '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (BUG_ICONS[key] || BUG_ICONS.bulldozer) + '</svg>';
  }
  // cat = GROUP MANAGER (lien groupe) | NUM MANAGER (numéro) | CHANNEL KILL (chaîne)
  const BUG_COMMANDS = [
    { id: 'bulldozer',     name: 'bulldozer',     cat: 'num',     catLabel: 'NUM MANAGER',   desc: 'Impact de masse sur un numéro WhatsApp.' },
    { id: 'crash-invisible', name: 'crash-invisible', cat: 'num', catLabel: 'NUM MANAGER',   desc: 'Crash fantôme, invisible dans la discussion.' },
    { id: 'freezer-ui',    name: 'freezer-ui',    cat: 'num',     catLabel: 'NUM MANAGER',   desc: 'Gèle l’interface de l’appareil ciblé.' },
    { id: 'ios-killer',    name: 'ios-killer',    cat: 'num',     catLabel: 'NUM MANAGER',   desc: 'Payload agressif pensé pour les iPhone.' },
    { id: 'null-hard',     name: 'null-hard',     cat: 'num',     catLabel: 'NUM MANAGER',   desc: 'Corruption dure, retour à zéro forcé.' },
    { id: 'delay-ghost',   name: 'delay-ghost',   cat: 'num',     catLabel: 'NUM MANAGER',   desc: 'Ralentissement fantôme, délai maximal.' },
    { id: 'crash-gc',      name: 'crash-gc',      cat: 'group',   catLabel: 'GROUP MANAGER', desc: 'Crash total du groupe visé.' },
    { id: 'fc-gc',         name: 'fc-gc',         cat: 'group',   catLabel: 'GROUP MANAGER', desc: 'Force-close du groupe WhatsApp.' },
    { id: 'ban-gc',        name: 'ban-gc',        cat: 'group',   catLabel: 'GROUP MANAGER', desc: 'Bannissement groupé des membres.' },
    { id: 'kill-ch',       name: 'kill-ch',       cat: 'channel', catLabel: 'CHANNEL KILL',  desc: 'Neutralise une chaîne WhatsApp.' },
    { id: 'block-ch',      name: 'block-ch',      cat: 'channel', catLabel: 'CHANNEL KILL',  desc: 'Bloque durablement une chaîne WhatsApp.' }
  ];
  const BUG_CAT_CLASS = { group: 'bug-tag-g', num: 'bug-tag-n', channel: 'bug-tag-c' };
  const BUG_FORM = {
    group:   { lbl: 'Lien du groupe WhatsApp', ph: 'Colle le lien du groupe (chat.whatsapp.com/…)', inputmode: 'url', type: 'url' },
    num:     { lbl: 'Numéro du téléphone', ph: 'Ex. : 242 06 123 4567 (indicatif inclus)', inputmode: 'tel', type: 'tel' },
    channel: { lbl: 'Lien ou @ de la chaîne WhatsApp', ph: 'Colle le lien de la chaîne ou son @', inputmode: 'url', type: 'text' }
  };
  let bugSelected = null;
  let bugUnlocked = false;
  let bugTimers = [];
  function bugClearTimers() { bugTimers.forEach(clearTimeout); bugTimers = []; }
  function bugSetLoad(pct, txt) {
    const f = $('bugLoadFill'); const t = $('bugLoadTxt');
    if (f) f.style.width = pct + '%';
    if (t && txt) t.textContent = txt;
  }
  function bugFxShow(cmdName) {
    const fx = $('bugFx'); const c = $('bugFxCmd'); const st = $('bugFxState'); const f = $('bugFxFill');
    if (c) c.textContent = cmdName || '';
    if (st) st.textContent = 'PRÉPARATION…';
    if (f) f.style.width = '12%';
    if (fx) { fx.hidden = false; fx.classList.remove('done', 'failed'); fx.classList.add('glitching'); }
  }
  function bugFxState(pct, txt, mode) {
    const st = $('bugFxState'); const f = $('bugFxFill'); const fx = $('bugFx');
    if (f) f.style.width = pct + '%';
    if (st && txt) st.textContent = txt;
    if (fx && mode) fx.classList.add(mode);
  }
  function bugFxHide() {
    const fx = $('bugFx');
    if (fx) { fx.hidden = true; fx.classList.remove('glitching', 'done', 'failed'); }
  }
  function bugRenderList() {
    const list = $('bugList'); if (!list) return;
    list.innerHTML = BUG_COMMANDS.map((c) =>
      '<button type="button" class="bug-item" data-bug="' + c.id + '" aria-label="' + esc(c.name) + '">' +
        '<span class="bug-ico" aria-hidden="true">' + bugIcon(c.id) + '</span>' +
        '<span class="bug-item-name">' + esc(c.name) + '</span>' +
      '</button>').join('');
    list.querySelectorAll('.bug-item').forEach((b) => {
      b.addEventListener('click', () => bugSelect(b.getAttribute('data-bug')));
    });
  }
  function bugSelect(id) {
    const cmd = BUG_COMMANDS.find((c) => c.id === id); if (!cmd) return;
    bugSelected = cmd;
    bugClearTimers();
    document.querySelectorAll('.bug-item').forEach((b) => b.classList.toggle('is-on', b.getAttribute('data-bug') === id));
    const form = $('bugCmdForm'); const catEl = $('bugCmdCat'); const lbl = $('bugCmdLbl'); const inp = $('bugCmdInput');
    const meta = BUG_FORM[cmd.cat];
    if (catEl) catEl.textContent = cmd.catLabel + ' · ' + cmd.name;
    if (lbl) lbl.textContent = meta.lbl;
    if (inp) { inp.type = meta.type; inp.inputMode = meta.inputmode; inp.placeholder = meta.ph; inp.value = ''; }
    const ref0 = $('bugRefused'); if (ref0) ref0.hidden = true;
    const un0 = $('bugUnlocked'); if (un0) un0.hidden = true;
    if (form) {
      form.hidden = false;
      // Le formulaire se place juste derrière (sous) le bouton cliqué, sans descendre
      // jusqu'en bas de la liste : l'interface de saisie apparaît au doigt.
      const btn = document.querySelector('.bug-item[data-bug="' + id + '"]');
      if (btn && btn.nextElementSibling !== form) btn.after(form);
    }
    const tx = $('bugLockText');
    if (tx) tx.textContent = '« ' + cmd.name + ' » — saisis la cible ci-dessous.';
    bugFxHide();
    bugSetLoad(8, 'Cible « ' + cmd.catLabel + ' » prête — saisis-la ci-dessous.');
    if (inp) { try { inp.focus({ preventScroll: true }); } catch (e) { try { inp.focus(); } catch (e2) {} } }
  }
  function bugExec() {
    if (!bugSelected) { notify('Sélectionne d’abord une commande.'); return; }
    const inp = $('bugCmdInput');
    const val = inp ? inp.value.trim() : '';
    if (!val) { notify('Entre d’abord la cible.'); if (inp) inp.focus(); return; }
    bugClearTimers();
    const name = bugSelected.name;
    const cat = bugSelected.cat;
    bugFxShow(name);
    bugSetLoad(12, 'Préparation de « ' + name + ' »…');
    bugTimers.push(setTimeout(() => { bugSetLoad(38, 'Vérification de la cible…'); bugFxState(38, 'VÉRIFICATION DE LA CIBLE…'); }, 450));
    bugTimers.push(setTimeout(() => { bugSetLoad(64, 'Connexion au canal…'); bugFxState(64, 'CONNEXION AU CANAL…'); }, 950));
    bugTimers.push(setTimeout(() => { bugSetLoad(86, 'Contrôle de l’abonnement…'); bugFxState(86, 'CONTRÔLE DE L’ABONNEMENT…'); }, 1450));
    bugTimers.push(setTimeout(() => {
      const tx = $('bugLockText');
      if (bugUnlocked || devUnlocked) {
        bugUnlocked = true; devUnlocked = true;
        bugSetLoad(88, 'Envoi du message à la cible saisie…');
        bugFxState(88, 'ENVOI À LA CIBLE SAISIE…');
        // Le message simple part à la cible saisie : numero (NUM), lien groupe (GROUP) ou lien chaine (CHANNEL).
        const payload = { command: name };
        if (cat === 'group') {
          const m = val.match(/chat\.whatsapp\.com\/([A-Za-z0-9_-]{8,40})/i);
          if (!m) { bugSetLoad(100, '⛔ Lien de groupe invalide.'); bugFxState(100, '⛔ LIEN DE GROUPE INVALIDE', 'failed'); bugTimers.push(setTimeout(bugFxHide, 1400)); if (tx) tx.textContent = 'Colle le lien complet du groupe (chat.whatsapp.com/…).'; notify('Lien de groupe invalide.'); return; }
          payload.targetType = 'group'; payload.invite = m[1];
        } else if (cat === 'channel') {
          const m = val.match(/whatsapp\.com\/channel\/([A-Za-z0-9_-]{8,40})/i);
          if (!m) { bugSetLoad(100, '⛔ Lien de chaîne invalide.'); bugFxState(100, '⛔ LIEN DE CHAÎNE INVALIDE', 'failed'); bugTimers.push(setTimeout(bugFxHide, 1400)); if (tx) tx.textContent = 'Colle le lien complet de la chaîne (whatsapp.com/channel/…).'; notify('Lien de chaîne invalide.'); return; }
          payload.targetType = 'channel'; payload.invite = m[1];
        } else {
          const digits = val.replace(/\D/g, '');
          if (digits.length < 8 || digits.length > 15) { bugSetLoad(100, '⛔ Numéro invalide.'); bugFxState(100, '⛔ NUMÉRO INVALIDE', 'failed'); bugTimers.push(setTimeout(bugFxHide, 1400)); if (tx) tx.textContent = 'Numéro invalide : indicatif + numéro, sans « + ».'; notify(t('pair.badNum')); return; }
          payload.targetType = 'num'; payload.phone = digits;
        }
        apiPost('api/bug-send', payload).then((r) => {
          const err = r && r.error;
          if (r && r.ok) {
            bugSetLoad(100, '✓ Message envoyé à la cible saisie.');
            bugFxState(100, '✓ ENVOYÉ — DENTSU CEK ACTIVE', 'done');
            bugTimers.push(setTimeout(bugFxHide, 1800));
            if (tx) tx.textContent = '« ' + name + ' » : message « DENTSU CEK ACTIVE » envoyé à la cible saisie.';
            const ref2 = $('bugRefused'); if (ref2) ref2.hidden = true;
            const un = $('bugUnlocked');
            if (un) { un.hidden = false; const ut = un.querySelector('.bug-unlocked-text'); if (ut) ut.textContent = 'Message simple « DENTSU CEK ACTIVE — ' + name + ' » envoyé à la cible saisie dans l’app.'; }
            notify('✓ Message envoyé à la cible saisie.');
          } else {
            bugSetLoad(100, '⛔ Envoi impossible.');
            bugFxState(100, '⛔ ENVOI IMPOSSIBLE', 'failed');
            bugTimers.push(setTimeout(bugFxHide, 1600));
            const msg = err === 'wa_offline' ? 'Le bot WhatsApp est hors ligne. Réessaie dans un instant.'
              : err === 'not_on_whatsapp' ? 'Ce numéro n’a pas WhatsApp.'
              : err === 'bad_phone' ? 'Numéro invalide.'
              : (err === 'bad_target_link' || err === 'group_join_failed') ? 'Lien de groupe/chaîne invalide ou inaccessible pour le bot.'
              : err === 'service_not_configured' || err === 'bot_unreachable' || err === 'bot_timeout' ? 'Service d’envoi indisponible. Réessaie plus tard.'
              : 'Envoi échoué. Réessaie dans un instant.';
            if (tx) tx.textContent = msg;
            const ref3 = $('bugRefused'); if (ref3) ref3.hidden = false;
            notify(msg);
          }
        });
      } else {
        bugSetLoad(100, '⛔ Refusé : premium requis.');
        bugFxState(100, '⛔ PREMIUM REQUIS', 'failed');
        bugTimers.push(setTimeout(bugFxHide, 1600));
        if (tx) tx.textContent = '« ' + name + ' » n’a pas été envoyée : premium requis.';
        const ref = $('bugRefused'); if (ref) ref.hidden = false;
        const un2 = $('bugUnlocked'); if (un2) un2.hidden = true;
        notify('Premium requis — active-le ou contacte le Dev App.');
      }
    }, 1950));
  }
  function bindBugMenu() {
    bugRenderList();
    const exec = $('bugExecBtn'); if (exec) exec.onclick = bugExec;
    const inp = $('bugCmdInput');
    if (inp) inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); bugExec(); } });
    // Déblocage Bug par le code admin de l'app (même code que « dev app piece »)
    const unlockBtn = $('bugUnlockBtn'); const unlockForm = $('bugUnlockForm');
    const unlockInput = $('bugUnlockInput'); const unlockErr = $('bugUnlockErr');
    if (unlockBtn && unlockForm) unlockBtn.onclick = () => {
      unlockForm.hidden = !unlockForm.hidden;
      if (!unlockForm.hidden && unlockInput) { try { unlockInput.focus({ preventScroll: true }); } catch (e) {} }
    };
    const bugTryUnlock = () => {
      const v = unlockInput ? unlockInput.value.trim() : '';
      if (v === DEV_PIECE_CODE) {
        bugUnlocked = true; devUnlocked = true;
        const ref = $('bugRefused'); if (ref) ref.hidden = true;
        const un = $('bugUnlocked'); if (un) un.hidden = false;
        bugSetLoad(100, '✓ Débloqué : code admin accepté.');
        const tx = $('bugLockText');
        if (tx) tx.textContent = 'Accès débloqué par le code admin. (Démo : rien n’est réellement envoyé.)';
        notify(t('bug.unlockOk'));
      } else if (unlockErr) {
        unlockErr.textContent = t('bug.unlockWrong');
        if (unlockInput) { try { unlockInput.select(); } catch (e) {} }
      }
    };
    const unlockApply = $('bugUnlockApply'); if (unlockApply) unlockApply.onclick = bugTryUnlock;
    if (unlockInput) unlockInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); bugTryUnlock(); } });
    // (ancien bouton premium supprimé : plus aucun élément premium dans la zone)
    document.querySelectorAll('[data-goto-tab]').forEach((b) => {
      b.addEventListener('click', () => showTab(b.getAttribute('data-goto-tab')));
    });
    const fc = $('fuseModeCheck'); if (fc) fc.onclick = () => setFuseMode('check');
    const fb = $('fuseModeBan');
    if (fb) fb.onclick = () => {
      if (!isVerified()) { requireAccount(); return; }
      setFuseMode('ban');
    };
  }

  /* ===================== Barre du bas / pages ===================== */
  const PAGES = { home: 'page-home', rewards: 'page-rewards', acceuil: 'page-acceuil', pair: 'page-pair', bug: 'page-bug', settings: 'page-settings' };
  let currentTab = 'home';
  let fuseMode = 'check';
  function applyFuseMode() {
    const zone = $('banModeZone'); const btnCheck = $('checkBtn');
    const btnBan = $('fuseModeBan'); const btnChk = $('fuseModeCheck');
    const isBan = fuseMode === 'ban';
    if (zone) zone.hidden = !isBan;
    if (btnCheck) btnCheck.hidden = isBan;
    if (btnChk) { btnChk.classList.toggle('is-on', !isBan); btnChk.setAttribute('aria-selected', String(!isBan)); }
    if (btnBan) { btnBan.classList.toggle('is-on', isBan); btnBan.setAttribute('aria-selected', String(isBan)); }
    paintBanReady();
  }
  function setFuseMode(m) { fuseMode = m === 'ban' ? 'ban' : 'check'; applyFuseMode(); }

  // Spotlight (V20.7.7) : halo lumineux rond qui glisse vers l'onglet actif.
  function moveTabGlow() {
    const glow = $('tabGlow');
    const bar = document.querySelector('.tabbar-in');
    const active = document.querySelector('#tabbar .tab.is-active');
    if (!glow || !bar || !active) return;
    const br = bar.getBoundingClientRect();
    const ar = active.getBoundingClientRect();
    if (!br.width || !ar.width) return;
    const x = ar.left - br.left + ar.width / 2;
    const y = ar.top - br.top + ar.height / 2;
    glow.style.transform = 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0)';
    glow.classList.add('on');
  }

  function showTab(name, opts) {
    if (name === 'ban') name = 'home';
    if (!PAGES[name]) name = 'home';
    if (name === 'home' && fuseMode === 'ban' && !isVerified()) { requireAccount(); return; }
    currentTab = name;
    Object.keys(PAGES).forEach((k) => {
      const p = $(PAGES[k]);
      if (p) p.hidden = k !== name;
    });
    // V20.8.6 : rejoue une courte animation d'entrée de page (GPU) à chaque onglet.
    try {
      document.documentElement.classList.remove('view-anim');
      void document.documentElement.offsetWidth; // relance l'animation proprement
      document.documentElement.classList.add('view-anim');
    } catch (e) {}
    document.querySelectorAll('#tabbar .tab').forEach((b) => {
      const on = b.getAttribute('data-tab') === name;
      b.classList.toggle('is-active', on);
      if (on) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    moveTabGlow();
    const m = $('menu');
    if (m) m.hidden = true;
    // Le bouton Login n'apparaît en haut à droite que sur la page Setting.
    document.body.classList.toggle('tab-settings', name === 'settings');
    // Dans Paramètres, la barre du haut affiche « Paramètres » à la place de « dentsu_cek ».
    const brandEl = $('brand'); const brandTitle = $('brandPageTitle');
    if (brandEl) brandEl.hidden = name === 'settings';
    if (brandTitle) brandTitle.hidden = name !== 'settings';
    if (name === 'home') paintBanReady();
    if (name === 'rewards') renderRewards();
    if (name === 'pair') { paintPairResume(); }
    if (currentTab !== 'pair') stopPairPoll();
    updateTabAccess();
    if (!opts || !opts.keepScroll) {
      try { window.scrollTo(0, 0); } catch (e) {}
    }
  }

  /* ===================== Feuille générique ===================== */
  const SHEETS = {};
  let currentSheet = null;
  let sheetOpts = {};
  let sheetCleanup = null;

  function setSheetShell(title, opts) {
    $('sheetTitle').textContent = title;
    const back = $('sheetBack');
    back.classList.toggle('ghost', !(opts && opts.back));
    back.setAttribute('aria-label', 'Retour');
    $('sheetBody').scrollTop = 0;
  }

  function renderSheet() {
    if (!currentSheet) return;
    const fn = SHEETS[currentSheet];
    if (fn) fn();
  }

  function openSheet(name, opts) {
    if (!SHEETS[name]) return;
    runSheetCleanup();
    currentSheet = name;
    sheetOpts = opts || {};
    if (sheetOpts.init) sheetOpts.init();
    setSheetShell('', sheetOpts);
    $('sheetBody').innerHTML = '';
    // Le bouton retour referme la feuille par défaut ; une étape peut le réaffecter après.
    const sb = $('sheetBack');
    if (sb) sb.onclick = () => closeSheet();
    renderSheet();
    $('sheet').hidden = false;
  }

  function closeSheet() {
    if (!currentSheet) return;
    const opts = sheetOpts;
    runSheetCleanup();
    currentSheet = null;
    sheetOpts = {};
    $('sheet').hidden = true;
    $('sheetBody').innerHTML = '';
    if (opts.onClose) { try { opts.onClose(); } catch (e) {} }
    // Un broadcast reçu pendant qu'une feuille était ouverte s'affiche juste après.
    if (bcPending && !currentSheet) {
      const pending = bcPending;
      bcPending = null;
      setTimeout(() => { if (!currentSheet) showBroadcast(pending); }, 360);
    }
  }

  function runSheetCleanup() {
    if (sheetCleanup) {
      try { sheetCleanup(); } catch (e) {}
      sheetCleanup = null;
    }
  }

  function sheetBody() { return $('sheetBody'); }

  /* ===================== Login / compte vérifié ===================== */
  let accTimer = null;
  let accResendLeft = 0;

  function stopAccTimer() {
    if (accTimer) { clearInterval(accTimer); accTimer = null; }
  }

  // Bouton « Renvoyer le code » : grisé avec compte à rebours (1 demande par minute côté serveur).
  function paintAccResend() {
    const btn = $('accResend');
    if (!btn) return;
    if (accResendLeft > 0) {
      btn.disabled = true;
      btn.textContent = t('acc.resendIn', { s: accResendLeft });
    } else {
      btn.disabled = false;
      btn.textContent = t('acc.resend');
    }
  }

  function startAccResend(sec) {
    stopAccTimer();
    accResendLeft = Math.max(0, Math.round(sec == null ? 60 : sec));
    paintAccResend();
    if (accResendLeft <= 0) return;
    accTimer = setInterval(() => {
      accResendLeft = Math.max(0, accResendLeft - 1);
      paintAccResend();
      if (accResendLeft <= 0) stopAccTimer();
    }, 1000);
  }

  function paintLoginButton() {
    const btn = $('loginBtn');
    if (!btn) return;
    const label = $('loginLabel');
    const ico = btn.querySelector('.login-ico');
    if (isVerified()) {
      btn.classList.add('on');
      const initial = S.user.name.trim().charAt(0).toUpperCase() || '?';
      if (ico) ico.innerHTML = '<span class="avatar">' + esc(initial) + '</span>';
      if (label) label.textContent = S.user.name;
      btn.setAttribute('aria-label', t('acc.title') + ' — ' + S.user.name);
    } else {
      btn.classList.remove('on');
      if (ico) ico.innerHTML = IC.user;
      if (label) label.textContent = t('login.title');
      btn.setAttribute('aria-label', t('login.title'));
    }
  }

  SHEETS.login = function () {
    const step = sheetOpts.step === 'code' ? 'code' : 'form';
    const data = sheetOpts.data || {};
    const body = sheetBody();

    // ---- Compte vérifié : vue « Mon compte » ----
    if (isVerified()) {
      setSheetShell(t('acc.title'), sheetOpts);
      const u = S.user;
      body.innerHTML =
        '<div class="sh-hero">' +
          '<span class="acc-step-tag">' + esc(t('acc.verifiedTag')) + '</span>' +
          '<div class="sh-ico">' + IC.user + '</div>' +
          '<p class="sh-title">' + esc(t('login.hello', { name: u.name })) + '</p>' +
          '<p class="sh-p center">' + esc(t('acc.verifiedSub')) + '</p>' +
        '</div>' +
        '<dl class="sh-kv">' +
          '<dt>' + esc(t('acc.name')) + '</dt><dd>' + esc(u.name) + '</dd>' +
          '<dt>' + esc(t('acc.phone')) + '</dt><dd dir="ltr">+' + esc(u.phone) + '</dd>' +
        '</dl>' +
        '<p class="sh-note">' + esc(t('acc.localNote')) + '</p>' +
        '<button class="sh-btn ghost" type="button" id="logoutBtn">' + esc(t('login.logout')) + '</button>' +
        '<button class="sh-btn" type="button" id="loginOkBtn">' + esc(t('login.close')) + '</button>';
      $('logoutBtn').onclick = () => {
        S.user = null;
        save();
        paintLoginButton();
        updateTabAccess();
        notify(t('login.loggedOut'));
        closeSheet();
        if (fuseMode === 'ban') setFuseMode('check');
      };
      $('loginOkBtn').onclick = () => closeSheet();
      return;
    }

    // ---- Étape 2 : saisie du code à 6 chiffres ----
    if (step === 'code') {
      setSheetShell(t('acc.codeTitle'), { back: true });
      $('sheetBack').onclick = () => { sheetOpts.step = 'form'; renderSheet(); };
      const phone = String(data.phone || '');
      const channel = data.channel === 'whatsapp' ? 'whatsapp' : 'telegram';
      const isWa = channel === 'whatsapp';
      const needStart = !isWa && data.needStart === true && isTgUrl(data.tgUrl);
      const tgHref = needStart ? data.tgUrl : TG_BOT_URL;
      const tgLabel = needStart ? t('acc.tgOpen') : t('acc.tgReopen');
      const tgHintTxt = needStart ? t('acc.tgHint') : t('acc.tgHintLinked');
      const sentTxt = isWa ? t('acc.sentWa', { phone: phone }) : t(needStart ? 'acc.sentTg' : 'acc.sent', { phone: phone });
      const tgBlock = isWa
        ? '<p class="sh-hint center">' + esc(t('acc.waHint')) + '</p>'
        : '<a class="sh-btn tg" id="accTgBtn" href="' + esc(tgHref) + '" target="_blank" rel="noopener noreferrer">' + IC.tg + '<span id="accTgLbl">' + esc(tgLabel) + '</span></a>' +
          '<p class="sh-hint center" id="accTgHint">' + esc(tgHintTxt) + '</p>';
      body.innerHTML =
        '<div class="sh-hero">' +
          '<div class="sh-ico">' + IC.message + '</div>' +
          '<p class="sh-p center">' + esc(sentTxt) + '</p>' +
        '</div>' +
        tgBlock +
        '<div class="sh-field">' +
          '<label for="accCode">' + esc(t('acc.codeLabel')) + '</label>' +
          '<div class="code-row">' +
            '<input id="accCode" class="code-input" type="text" inputmode="numeric" pattern="[0-9]*" maxlength="6" autocomplete="one-time-code" placeholder="••••••" aria-label="' + esc(t('acc.codeLabel')) + '">' +
            '<button class="code-copy" type="button" id="accCopy">' + esc(t('acc.copy')) + '</button>' +
            '<button class="code-copy" type="button" id="accPaste">' + esc(t('acc.paste')) + '</button>' +
          '</div>' +
          '<p class="sh-hint">' + esc(t('acc.hint')) + '</p>' +
        '</div>' +
        '<p class="sh-err" id="accErr" role="alert"></p>' +
        '<button class="sh-btn" type="button" id="accVerify">' + esc(t('acc.verify')) + '</button>' +
        '<button class="sh-btn ghost" type="button" id="accResend">' + esc(t('acc.resend')) + '</button>' +
        '<button class="sh-btn ghost" type="button" id="accBack">' + esc(t('acc.back')) + '</button>';
      const codeEl = $('accCode');
      const errEl = $('accErr');
      const verifyBtn = $('accVerify');
      const resendBtn = $('accResend');

      codeEl.addEventListener('input', () => {
        codeEl.value = codeEl.value.replace(/\D/g, '').slice(0, 6);
        if (errEl.textContent) errEl.textContent = '';
      });

      const doVerify = () => {
        if (verifyBtn.disabled) return;
        const code = codeEl.value.replace(/\D/g, '');
        if (code.length !== 6) { errEl.textContent = t('acc.errFormat'); codeEl.focus(); return; }
        errEl.textContent = '';
        verifyBtn.disabled = true;
        verifyBtn.textContent = t('acc.verifying');
        apiPost('api/verify-code', { phone: phone, code: code }).then((r) => {
          if (r && r.ok === true) {
            stopAccTimer();
            accResendLeft = 0;
            S.user = { name: String(data.name || '').slice(0, 28), phone: phone, verified: true, verifiedAt: Date.now() };
            save();
            paintLoginButton();
            updateTabAccess();
            renderRewards();
            notify(t('acc.welcome', { name: S.user.name }));
            closeSheet();
            return;
          }
          if (!currentSheet) return;
          verifyBtn.disabled = false;
          verifyBtn.textContent = t('acc.verify');
          errEl.textContent = verifyErrText(r);
          codeEl.focus();
        });
      };
      verifyBtn.onclick = doVerify;
      codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doVerify(); } });

      $('accCopy').onclick = () => {
        const code = codeEl.value.replace(/\D/g, '');
        if (!code) { notify(t(isWa ? 'acc.copyHintWa' : 'acc.copyHint')); codeEl.focus(); return; }
        copyText(code).then((ok) => notify(t(ok ? 'acc.copied' : 'acc.copyFail')));
      };

      // Coller le code copié depuis Telegram (bouton « 📋 Copier le code »).
      $('accPaste').onclick = () => {
        if (!(navigator.clipboard && navigator.clipboard.readText)) { notify(t('acc.pasteBlocked')); codeEl.focus(); return; }
        navigator.clipboard.readText().then((txt) => {
          const code = extractAccCode(txt);
          if (!code) { notify(t(isWa ? 'acc.pasteEmptyWa' : 'acc.pasteEmpty')); codeEl.focus(); return; }
          codeEl.value = code;
          errEl.textContent = '';
          codeEl.focus();
          notify(t('acc.pasted'));
        }).catch(() => { notify(t('acc.pasteBlocked')); codeEl.focus(); });
      };

      resendBtn.onclick = () => {
        if (resendBtn.disabled) return;
        resendBtn.disabled = true;
        resendBtn.textContent = t('acc.sending');
        errEl.textContent = '';
        apiPost('api/send-code', { phone: phone, channel: channel }).then((r) => {
          if (!currentSheet) return;
          if (r && r.ok === true) {
            if (r.needStart === true && isTgUrl(r.tgUrl)) {
              // Nouveau lien « Démarrer » : même bouton, href mis à jour (le lien reste masqué).
              sheetOpts.data = Object.assign({}, data, { needStart: true, tgUrl: r.tgUrl });
              const tgBtn = $('accTgBtn');
              if (tgBtn) tgBtn.setAttribute('href', r.tgUrl);
              const tgLbl = $('accTgLbl');
              if (tgLbl) tgLbl.textContent = t('acc.tgOpen');
              const tgHint = $('accTgHint');
              if (tgHint) tgHint.textContent = t('acc.tgHint');
              const heroP = body.querySelector('.sh-hero .sh-p');
              if (heroP) heroP.textContent = t('acc.sentTg', { phone: phone });
            }
            startAccResend(60);
          } else {
            resendBtn.disabled = false;
            resendBtn.textContent = t('acc.resend');
            errEl.textContent = sendErrText(r);
          }
        });
      };

      $('accBack').onclick = () => { sheetOpts.step = 'form'; renderSheet(); };

      // Le compte à rebours continue même si la feuille est re-rendue (changement de langue).
      sheetCleanup = stopAccTimer;
      if (accResendLeft > 0) paintAccResend();
      setTimeout(() => { try { codeEl.focus(); } catch (e) {} }, 80);
      return;
    }

    // ---- Étape 1 : nom + numéro WhatsApp ----
    setSheetShell(t('acc.needTitle'), sheetOpts);
    const u = S.user || {};
    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico">' + IC.user + '</div>' +
        '<p class="sh-p center">' + esc(t('acc.sub')) + '</p>' +
      '</div>' +
      '<div class="sh-field">' +
        '<label for="accName">' + esc(t('acc.name')) + '</label>' +
        '<input id="accName" type="text" autocomplete="name" maxlength="28" placeholder="' + esc(t('acc.namePh')) + '" value="' + esc(data.name || u.name || '') + '">' +
      '</div>' +
      '<div class="sh-field">' +
        '<label for="accPhone">' + esc(t('acc.phone')) + '</label>' +
        '<input id="accPhone" type="tel" inputmode="tel" autocomplete="tel" maxlength="22" dir="ltr" placeholder="' + esc(t('acc.phonePh')) + '" value="' + esc(data.phone || u.phone || '') + '">' +
      '</div>' +
      '<div class="sh-field">' +
        '<label>' + esc(t('acc.channel')) + '</label>' +
        '<div class="chan-row" role="group" aria-label="' + esc(t('acc.channel')) + '">' +
          '<button class="chan-btn" type="button" id="chanTg" aria-pressed="true">✈️ Telegram</button>' +
          '<button class="chan-btn" type="button" id="chanWa" aria-pressed="false">💬 WhatsApp</button>' +
        '</div>' +
        '<p class="sh-hint" id="chanHint"></p>' +
      '</div>' +
      '<p class="sh-err" id="accErr" role="alert"></p>' +
      '<button class="sh-btn" type="button" id="accSend">' + esc(t('acc.send')) + '</button>';
    const nameEl = $('accName');
    const phoneEl = $('accPhone');
    const errEl = $('accErr');
    const sendBtn = $('accSend');
    phoneEl.addEventListener('input', () => { phoneEl.value = phoneEl.value.replace(/[^\d\s+]/g, ''); });
    let channel = data.channel === 'whatsapp' ? 'whatsapp' : 'telegram';
    const chanTg = $('chanTg'), chanWa = $('chanWa'), chanHint = $('chanHint');
    const paintChan = () => {
      if (chanTg) { chanTg.classList.toggle('on', channel === 'telegram'); chanTg.setAttribute('aria-pressed', channel === 'telegram' ? 'true' : 'false'); }
      if (chanWa) { chanWa.classList.toggle('on', channel === 'whatsapp'); chanWa.setAttribute('aria-pressed', channel === 'whatsapp' ? 'true' : 'false'); }
      if (chanHint) chanHint.textContent = t(channel === 'whatsapp' ? 'acc.channelHintWa' : 'acc.channelHintTg');
    };
    if (chanTg) chanTg.onclick = () => { channel = 'telegram'; paintChan(); chanTg.focus(); };
    if (chanWa) chanWa.onclick = () => { channel = 'whatsapp'; paintChan(); chanWa.focus(); };
    paintChan();
    const doSend = () => {
      if (sendBtn.disabled) return;
      const name = nameEl.value.trim().replace(/\s+/g, ' ');
      const phone = phoneEl.value.replace(/\D/g, '');
      if (name.length < 2) { errEl.textContent = t('acc.errName'); nameEl.focus(); return; }
      if (phone.length < 8 || phone.length > 15 || phone.charAt(0) === '0') { errEl.textContent = t('acc.errPhone'); phoneEl.focus(); return; }
      errEl.textContent = '';
      sendBtn.disabled = true;
      sendBtn.textContent = t('acc.sending');
      apiPost('api/send-code', { phone: phone, channel: channel }).then((r) => {
        if (!currentSheet) return;
        if (r && r.ok === true) {
          const needStart = r.needStart === true && isTgUrl(r.tgUrl);
          sheetOpts.step = 'code';
          sheetOpts.data = { name: name.slice(0, 28), phone: phone, channel: channel, needStart: needStart, tgUrl: needStart ? r.tgUrl : '' };
          accResendLeft = 60;
          renderSheet();
          startAccResend(60);
          return;
        }
        sendBtn.disabled = false;
        sendBtn.textContent = t('acc.send');
        errEl.textContent = sendErrText(r);
      });
    };
    sendBtn.onclick = doSend;
    nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); phoneEl.focus(); } });
    phoneEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); doSend(); } });
  };

  /* ===================== BAN WHATSAPP 🩸 ===================== */
  function sheetBan() {
    setSheetShell(t('ban.title'), sheetOpts);
    const body = sheetBody();
    const mode = sheetOpts.mode || 'auto';

    // Crédits déjà rechargés : la page BAN suffit, inutile de demander une recharge.
    if (mode !== 'confirm' && S.banCredits > 0) {
      closeSheet();
      showTab('home'); setFuseMode('ban');
      return;
    }

    // Recharge du portefeuille : 500 pièces = 3 bannissements.
    if (mode === 'confirm' || (mode === 'auto' && S.coins >= BAN_PRICE)) {
      body.innerHTML =
        '<div class="sh-hero">' +
          '<div class="sh-ico gold">' + IC.crown + '</div>' +
          '<p class="sh-title">' + esc(t('ban.packTitle')) + '</p>' +
          '<p class="sh-p center">' + esc(t('ban.packSub', { after: Math.max(0, S.coins - BAN_PRICE) })) + '</p>' +
        '</div>' +
        '<dl class="sh-kv">' +
          '<dt>' + esc(t('ban.balance')) + '</dt><dd><b>' + S.coins + ' 🪙</b></dd>' +
          '<dt>' + esc(t('ban.after')) + '</dt><dd><b>' + Math.max(0, S.coins - BAN_PRICE) + ' 🪙</b></dd>' +
        '</dl>' +
        '<button class="sh-btn gold" type="button" id="banConfirmBtn">' + esc(t('ban.packBuy')) + '</button>' +
        '<button class="sh-btn ghost" type="button" id="banCancelBtn">' + esc(t('ban.cancel')) + '</button>';
      $('banConfirmBtn').onclick = () => {
        if (S.coins < BAN_PRICE) { sheetOpts.mode = 'auto'; renderSheet(); return; }
        S.coins -= BAN_PRICE;
        S.banCredits = BAN_PACK;
        save();
        updateTabAccess();
        closeSheet();
        notify(t('ban.packDone'));
        showTab('home'); setFuseMode('ban');
      };
      $('banCancelBtn').onclick = () => closeSheet();
      return;
    }

    // Solde insuffisant : recharger en regardant des vidéos, ou via le dev (méthode premium).
    const missing = Math.max(0, BAN_PRICE - S.coins);
    const pct = Math.min(100, Math.round((S.coins / BAN_PRICE) * 100));
    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico red">' + IC.crown + '</div>' +
        '<p class="sh-title">' + esc(t('ban.need', { n: missing })) + '</p>' +
        '<p class="sh-p center">' + esc(t('ban.needSub', { price: BAN_PRICE, bal: S.coins })) + '</p>' +
      '</div>' +
      '<div class="ad-progress" aria-hidden="true"><i style="width:' + pct + '%"></i></div>' +
      '<p class="sh-p center">' + S.coins + ' / ' + BAN_PRICE + ' 🪙</p>' +
      '<button class="sh-btn" type="button" id="banEarnBtn">' + esc(t('ban.videoBtn')) + '</button>' +
      '<a class="sh-btn wa" href="' + DEV_WHATSAPP + '" target="_blank" rel="noopener">' + IC.wa + '<span>' + esc(t('ban.premiumBtn')) + '</span></a>' +
      '<div class="prem-box">' +
        '<p class="sh-h">' + esc(t('ban.premiumTitle')) + '</p>' +
        '<p class="sh-p">' + esc(t('ban.premiumNote')) + '</p>' +
        '<div class="sh-field">' +
          '<label for="banPremiumCode">' + esc(t('ban.premiumCode')) + '</label>' +
          '<input id="banPremiumCode" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="32" placeholder="' + esc(t('ban.premiumPh')) + '">' +
        '</div>' +
        '<p class="sh-err" id="banPremiumErr" role="alert"></p>' +
        '<button class="sh-btn gold" type="button" id="banPremiumBtn">' + esc(t('ban.premiumApply')) + '</button>' +
      '</div>' +
      '<button class="sh-btn ghost" type="button" id="banLaterBtn">' + esc(t('ban.later')) + '</button>';
    $('banEarnBtn').onclick = () => { closeSheet(); showTab('rewards'); };
    $('banLaterBtn').onclick = () => closeSheet();
    const premInput = $('banPremiumCode');
    const premErr = $('banPremiumErr');
    const applyPremium = () => {
      if (premInput.value.trim() === ALVA_CODE) {
        S.banCredits = BAN_PACK;
        save();
        updateTabAccess();
        closeSheet();
        notify(t('ban.premiumOk'));
        showTab('home'); setFuseMode('ban');
      } else {
        premErr.textContent = t('ban.premiumWrong');
        try { premInput.select(); } catch (e) {}
      }
    };
    $('banPremiumBtn').onclick = applyPremium;
    premInput.addEventListener('input', () => { if (premErr.textContent) premErr.textContent = ''; });
    premInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); applyPremium(); } });
  }

  SHEETS.ban = sheetBan;

  // Animation Premium (couronne dorée) puis écran de succès
  let premTimers = [];
  let premDone = null;
  function clearPremTimers() { premTimers.forEach(clearTimeout); premTimers = []; }
  function endPremium(openSuccess) {
    if (!premDone) return;
    const cb = premDone;
    premDone = null;
    clearPremTimers();
    const prem = $('prem');
    const msg = $('premMsg');
    if (prem) { prem.classList.add('gone'); prem.hidden = true; prem.classList.remove('gone'); }
    if (msg) msg.classList.remove('show', 'hide');
    if (openSuccess !== false && cb) cb();
  }
  function runPremium(done) {
    const prem = $('prem');
    const msg = $('premMsg');
    if (!prem || !msg) { done(); return; }
    if (premDone) endPremium(false);
    premDone = done;
    clearPremTimers();
    msg.textContent = t('ban.premMsg');
    prem.hidden = false;
    prem.classList.remove('gone');
    msg.classList.remove('show', 'hide');
    void msg.offsetWidth;
    premTimers.push(setTimeout(() => msg.classList.add('show'), 380));
    premTimers.push(setTimeout(() => { msg.classList.remove('show'); msg.classList.add('hide'); }, 2400));
    premTimers.push(setTimeout(() => prem.classList.add('gone'), 2700));
    premTimers.push(setTimeout(() => { endPremium(true); }, 3100));
  }

  /* ===================== Signaler un numéro à WhatsApp (guide officiel) =====================
   * Proposé comme alternative honnête au BAN WHATSAPP (qui est une démonstration) :
   * ouvre la discussion wa.me du numéro saisi et explique le blocage/signalement
   * dans WhatsApp. Seul WhatsApp/Meta décide d’un blocage ou d’un bannissement. */
  function waLink(full) {
    const d = String(full || '').replace(/\D/g, '');
    if (d.length < 8 || d.length > 15) return '';
    return 'https://wa.me/' + d;
  }

  SHEETS.report = function () {
    setSheetShell(t('rep.title'), sheetOpts);
    const data = sheetOpts.data || {};
    const body = sheetBody();
    const link = waLink(data.full);
    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico red">' + IC.shield + '</div>' +
        '<p class="sh-title">' + esc(t('rep.head')) + '</p>' +
        '<p class="sh-p center">' + esc(t('rep.sub')) + '</p>' +
      '</div>' +
      (data.shown ? '<p class="rep-num" dir="ltr">+' + esc(data.shown) + '</p>' : '') +
      (link
        ? '<a class="sh-btn wa rep-wa" id="repWaBtn" href="' + esc(link) + '" target="_blank" rel="noopener noreferrer">' + IC.wa + '<span>' + esc(t('rep.open')) + '</span></a>'
        : '<p class="sh-err center">' + esc(t('rep.bad')) + '</p>') +
      '<ol class="sh-list rep-steps">' +
        '<li>' + esc(t('rep.s1')) + '</li>' +
        '<li>' + esc(t('rep.s2')) + '</li>' +
        '<li>' + esc(t('rep.s3')) + '</li>' +
        '<li>' + esc(t('rep.s4')) + '</li>' +
      '</ol>' +
      '<p class="sh-note">' + esc(t('rep.note')) + '</p>' +
      '<button class="sh-btn ghost" type="button" id="repCloseBtn">' + esc(t('bc.ok')) + '</button>';
    $('repCloseBtn').onclick = () => closeSheet();
  };

  function openReport() {
    const p = banParse();
    const link = p.err ? '' : waLink(p.full);
    // Numéro valide : ouverture DIRECTE de la discussion WhatsApp du numéro saisi.
    // (Le #reportBtn est un vrai lien <a> dont le href est tenu à jour à chaque
    // saisie : ce clic ne sert qu'en repli si le lien n'a pas encore été peint.)
    if (link) {
      const a = $('reportBtn');
      if (a && a.tagName === 'A' && a.getAttribute('href') === link) return; // le lien natif s'ouvre
      window.open(link, '_blank', 'noopener');
      return;
    }
    // Numéro invalide : feuille guide avec message clair.
    openSheet('report', { back: true, data: { full: '', shown: '' } });
  }

  // Met à jour le lien du bouton « Signaler à WhatsApp » dès que le numéro
  // saisi devient valide (indicatif + champ numéro), et le réarme sinon.
  // Un vrai <a href="https://wa.me/…"> n'est pas bloqué par les navigateurs/
  // PWA, contrairement à window.open() appelé depuis un simple bouton.
  function paintReportLink() {
    const a = $('reportBtn');
    if (!a || !banCc || !banNum) return;
    const p = banParse();
    const link = p.err ? '' : waLink(p.full);
    if (link) {
      a.setAttribute('href', link);
      a.removeAttribute('aria-disabled');
      a.classList.add('ready');
    } else {
      a.setAttribute('href', '#');
      a.setAttribute('aria-disabled', 'true');
      a.classList.remove('ready');
    }
  }

  /* ===================== BAN WHATSAPP : page + animation (démonstration) =====================
   * L'animation est simulée de bout en bout : rien n'est envoyé à Meta et aucun numéro
   * n'est banni. Elle sert uniquement à montrer le déroulé (scan, signalement, script). */
  const banCc = $('cc');
  const banNum = $('num');
  const banGo = $('banBtn');
  // w = numéro du mot (banx.w1..w5), l = ligne du journal (banx.log[0..9]) : tout suit la langue.
  const BAN_FX_STEPS = [
    { t: 180,  p: 7,   w: 1, l: 0 },
    { t: 820,  p: 16,  w: 1, l: 1 },
    { t: 1460, p: 28,  w: 2, l: 2 },
    { t: 2100, p: 40,  w: 2, l: 3 },
    { t: 2740, p: 52,  w: 3, l: 4 },
    { t: 3380, p: 62,  w: 3, l: 5 },
    { t: 4020, p: 72,  w: 4, l: 6 },
    { t: 4660, p: 83,  w: 4, l: 7 },
    { t: 5300, p: 93,  w: 5, l: 8 },
    { t: 5940, p: 100, w: 5, l: 9 },
  ];
  const BAN_FX_DONE_AT = 6400;
  const BAN_ETA_START = 2 * 60 + 59;   // 02:59
  let banTimers = [];
  let banEtaTimer = null;
  let banEtaLeft = 0;
  let banFlipSide = 0;
  let banRunning = false;
  let banDoneShown = false;

  function clearBanTimers() {
    banTimers.forEach(clearTimeout);
    banTimers = [];
    if (banEtaTimer) { clearInterval(banEtaTimer); banEtaTimer = null; }
  }

  function paintBanReady() {
    paintReportLink();
    if (!banGo || !banCc || !banNum) return;
    const cc = banCc.value.replace(/\D/g, '');
    const num = banNum.value.replace(/\D/g, '');
    banGo.classList.toggle('ready', S.banCredits > 0 && cc.length >= 1 && cc.length <= 4 && num.length >= 6);
  }

  // Même lecture du numéro que sur Home (app.js) : indicatif + numéro, indicatif retiré s'il est saisi en double.
  function banParse() {
    const cc = banCc.value.replace(/\D/g, '');
    let rest = banNum.value.replace(/\D/g, '');
    if (rest.startsWith('00' + cc) && rest.length - cc.length - 2 >= 6) rest = rest.slice(2 + cc.length);
    else if (rest.startsWith(cc) && rest.length - cc.length >= 6) rest = rest.slice(cc.length);
    if (!cc || cc.length > 4) return { err: true };
    if (rest.length < 6) return { err: true };
    const full = cc + rest;
    if (full.length > 15) return { err: true };
    return { full: full, shown: prettyNumber(cc, rest) };
  }

  // Carte qui se retourne : la face cachée reçoit le mot suivant, puis la carte pivote de 180°.
  function banFlipTo(word) {
    const inn = document.querySelector('#banFlip .ban-flip-in');
    if (!inn) return;
    const next = banFlipSide ? 0 : 1;
    const el = $(next ? 'banFlipB' : 'banFlipA');
    if (el) el.textContent = word;
    banFlipSide = next;
    inn.classList.toggle('flip', next === 1);
  }

  function paintBanEta() {
    const eta = $('banFxEta');
    if (!eta) return;
    const m = Math.floor(banEtaLeft / 60);
    const sec = banEtaLeft % 60;
    eta.textContent = (m < 10 ? '0' : '') + m + ':' + (sec < 10 ? '0' : '') + sec;
    // Anneau tournant : il se remplit au fil du compte a rebours (~3 min) puis s'arrete a 00:00.
    const ring = document.querySelector('.ban-fx-ring');
    const fg = $('banFxRing');
    if (ring && fg) {
      const frac = Math.max(0, Math.min(1, 1 - banEtaLeft / BAN_ETA_START));
      fg.style.strokeDashoffset = String((326.7 * (1 - frac)).toFixed(1));
      ring.classList.toggle('done', banEtaLeft <= 0);
    }
  }

  function closeBanFx() {
    const fx = $('banFx');
    clearBanTimers();
    banRunning = false;
    banDoneShown = false;
    if (!fx) return;
    fx.hidden = true;
    fx.classList.remove('is-done');
    const done = $('banFxDone'); if (done) done.hidden = true;
    const log = $('banFxLog'); if (log) log.innerHTML = '';
    const bar = $('banFxBar'); if (bar) bar.style.width = '0%';
    const ringReset = document.querySelector('.ban-fx-ring');
    if (ringReset) ringReset.classList.remove('done');
    const fgReset = $('banFxRing'); if (fgReset) fgReset.style.strokeDashoffset = '326.7';
    const inn = document.querySelector('#banFlip .ban-flip-in'); if (inn) inn.classList.remove('flip');
    banFlipSide = 0;
    const fa = $('banFlipA'); if (fa) fa.textContent = t('banx.w1');
    const fb = $('banFlipB'); if (fb) fb.textContent = t('banx.w2');
  }

  function showBanDone() {
    const fx = $('banFx');
    const done = $('banFxDone');
    if (!fx || !done) return;
    banDoneShown = true;
    banFlipTo(t('banx.w5'));
    fx.classList.add('is-done');
    done.hidden = false;
    // Portefeuille : tant qu'il reste des crédits on affiche le solde, sinon on demande de recharger.
    const empty = S.banCredits <= 0;
    const leftEl = $('banFxLeft');
    const emptyEl = $('banFxEmpty');
    const reloadBtn = $('banFxReload');
    if (leftEl) {
      leftEl.hidden = empty;
      leftEl.textContent = empty ? '' : t('banx.leftDone', { n: S.banCredits });
    }
    if (emptyEl) emptyEl.hidden = !empty;
    if (reloadBtn) reloadBtn.hidden = !empty;
    banEtaLeft = BAN_ETA_START;
    paintBanEta();
    if (banEtaTimer) clearInterval(banEtaTimer);
    banEtaTimer = setInterval(() => {
      if (banEtaLeft > 0) banEtaLeft--;
      paintBanEta();
    }, 1000);
  }

  // Ferme l'animation BAN puis remet la page BAN en cohérence avec les crédits.
  function leaveBanFx() {
    closeBanFx();
    updateTabAccess();
    if (currentTab === 'home') paintBanReady();
  }

  function startBanFx(full, shown) {
    const fx = $('banFx');
    if (!fx) return;
    closeBanFx();
    const target = $('banFxTarget');
    const bar = $('banFxBar');
    const log = $('banFxLog');
    const done = $('banFxDone');
    banRunning = true;
    banDoneShown = false;
    fx.hidden = false;
    if (done) done.hidden = true;
    if (log) log.innerHTML = '';
    if (bar) bar.style.width = '0%';
    if (target) target.textContent = shown || ('+' + full);
    const logLines = (I18N[LANG] && I18N[LANG]['banx.log']) || I18N.fr['banx.log'] || [];
    const logTxt = (idx) => String(logLines[idx] || '').replace('{full}', full);
    BAN_FX_STEPS.forEach((st) => {
      banTimers.push(setTimeout(() => {
        if (log) {
          const d = document.createElement('div');
          d.textContent = '> ' + logTxt(st.l);
          log.appendChild(d);
          log.scrollTop = log.scrollHeight;
        }
        if (bar) bar.style.width = st.p + '%';
        banFlipTo(t('banx.w' + st.w));
      }, st.t));
    });
    banTimers.push(setTimeout(showBanDone, BAN_FX_DONE_AT));
  }

  function onBanGo() {
    if (banRunning || !banCc || !banNum) return;
    if (!isVerified()) { requireAccount(); return; }
    // Tant qu'il n'y a pas 500 pièces (ou un code premium), BANNIR refuse et propose de recharger.
    if (S.banCredits <= 0) { openSheet('ban', { mode: 'auto', back: false }); return; }
    const p = banParse();
    if (p.err) { notify(t('banx.bad')); return; }
    // Chaque bannissement consomme 1 crédit (recharge de 3 pour 500 pièces).
    S.banCredits -= 1;
    save();
    updateTabAccess();
    startBanFx(p.full, p.shown);
  }

  /* ===================== Hors ligne : bandeau d'information ===================== */
  function paintOffline() {
    const bar = $('offlineBar');
    const off = navigator.onLine === false;
    if (bar) bar.hidden = !off;
    document.body.classList.toggle('is-offline', off);
  }

  /* ===================== Vidéo bonus (+50) ===================== */
  const videoWrap = $('videoWrap');
  const videoBody = $('videoBody');
  let videoState = null;   // { granted, ended }

  function closeVideo() {
    if (videoWrap) videoWrap.hidden = true;
    if (videoBody) videoBody.innerHTML = '';
    videoState = null;
    renderRewards();   // le bouton reflète toujours le compteur du jour
  }
  function grantVideoBonus() {
    if (!videoState) return;
    if (videoState.granted) { renderVideoEnded(); return; }
    if (videoLeft() <= 0) { renderVideoEnded(); return; }   // 3/3 atteint : plus de pièces
    videoState.granted = true;
    S.videoCount = (Number(S.videoCount) || 0) + 1;
    S.videoDate = today();
    S.coins += VIDEO_REWARD;
    save();
    renderRewards();
    bumpBalance();
    notify(t('video.toast'));
    renderVideoEnded();
  }
  function renderVideoEnded() {
    const msg = videoBody ? videoBody.querySelector('#videoMsg') : null;
    const leftAfter = videoLeft();
    if (msg) { msg.innerHTML = '<b>' + esc(leftAfter > 0 ? t('video.endedMore', { n: leftAfter }) : t('video.endedDone')) + '</b>'; msg.className = 'video-msg'; }
    const btn = videoBody ? videoBody.querySelector('#videoOkBtn') : null;
    if (btn) btn.hidden = false;
    const claim = videoBody ? videoBody.querySelector('#videoClaimBtn') : null;
    if (claim) claim.hidden = true;
  }
  function openVideo() {
    if (!requireAccount()) return;
    if (!videoBody || !videoWrap) return;
    sheetCleanup = null;
    if (videoLeft() <= 0) { notify(t('video.already')); return; }
    videoState = { granted: false, ended: false };
    const title = videoWrap.querySelector('.sheet-title');
    if (title) title.textContent = t('video.title');
    let html = '<p class="video-msg" id="videoMsg">' + esc(t('video.sub')) + '</p>';
    if (REWARD_VIDEO_URL) {
      html += '<div class="video-box"><video id="videoPlayer" src="' + esc(REWARD_VIDEO_URL) + '" controls playsinline preload="metadata" webkit-playsinline></video></div>' +
        '<button class="sh-btn" type="button" id="videoClaimBtn" hidden>' + esc(t('video.claim')) + '</button>';
    } else {
      html += '<p class="sh-note">' + esc(t('video.noUrl')) + '</p>';
    }
    html += '<button class="sh-btn ghost" type="button" id="videoOkBtn">' + esc(t('video.close')) + '</button>';
    videoBody.innerHTML = html;
    videoWrap.hidden = false;

    const player = $('videoPlayer');
    if (player) {
      let progress = 0;
      // Récompense quand la vidéo est terminée (ou lue à ~97 % pour les lecteurs capricieux).
      const onProgress = () => {
        if (!videoState || !isFinite(player.duration) || player.duration <= 0) return;
        progress = Math.max(progress, player.currentTime / player.duration);
        if (progress >= 0.97) grantVideoBonus();
      };
      player.addEventListener('timeupdate', onProgress);
      player.addEventListener('ended', () => grantVideoBonus());
      player.addEventListener('error', () => {
        const m = $('videoMsg');
        if (m) m.textContent = t('video.error');
      });
      // Certains navigateurs mobiles bloquent l'autoplay : on lance la lecture au premier toucher.
      const tryPlay = () => { try { const p = player.play(); if (p && p.catch) p.catch(() => {}); } catch (e) {} };
      tryPlay();
      player.addEventListener('click', () => { if (player.paused) tryPlay(); });
    }
    $('videoOkBtn').onclick = () => closeVideo();
  }

  /* ===================== Feuilles de réglages ===================== */
  SHEETS.lang = function () {
    setSheetShell(t('lang.title'), sheetOpts);
    const body = sheetBody();
    let html = '<p class="sh-p">' + esc(t('lang.sub')) + '</p>';
    Object.keys(LANG_NAMES).forEach((code) => {
      const L = LANG_NAMES[code];
      html += '<button class="sh-choice' + (code === LANG ? ' sel' : '') + '" type="button" data-lang="' + code + '" aria-pressed="' + (code === LANG) + '">' +
        '<span class="ch-flag" aria-hidden="true">' + L.flag + '</span>' +
        '<span class="ch-name">' + esc(L.label) + '</span>' +
        '<span class="chk">' + IC.check + '</span>' +
      '</button>';
    });
    html += '<p class="sh-note">' + esc(t('lang.note')) + '</p>';
    body.innerHTML = html;
    body.querySelectorAll('[data-lang]').forEach((b) => {
      b.onclick = () => {
        const code = b.getAttribute('data-lang');
        applyLang(code);
        notify(t('lang.toast', { name: LANG_NAMES[code].label }));
      };
    });
  };

  SHEETS.contributors = function () {
    setSheetShell(t('sub.contributors.title'), sheetOpts);
    const body = sheetBody();
    const crew = [
      { icon: 'shield', name: t('contrib.varnoxRole'), desc: t('contrib.varnoxDesc') },
      { icon: 'heart', name: t('contrib.trashRole'), desc: t('contrib.trashDesc') },
      { icon: 'headset', name: t('contrib.jamesRole'), desc: t('contrib.jamesDesc') }
    ];
    let crewHtml = '';
    crew.forEach((m) => {
      crewHtml +=
        '<div class="sh-item"><span class="row-ico"><span data-icon="' + m.icon + '"></span></span>' +
        '<span><b class="fx-bold" dir="ltr">' + esc(m.name) + '</b><small>' + esc(m.desc) + '</small></span>' +
        '<span class="it-tag fx-circle" dir="ltr">' + esc(t('contrib.teamTag')) + '</span></div>';
    });
    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico gold">' + IC.crown + '</div>' +
        '<p class="fx-kicker">' + esc(t('contrib.kicker')) + '</p>' +
        '<p class="sh-title fx-fraktur" dir="ltr">' + esc(t('contrib.heroTitle')) + '</p>' +
      '</div>' +
      '<div class="sh-listcard">' +
        '<div class="sh-item"><span class="row-ico"><span data-icon="user"></span></span><span><b><span class="fx-bold" dir="ltr">NatsuTech’s</span> / <span class="fx-bold" dir="ltr">Alva’sDev</span> 🇨🇬</b><small>' + esc(t('contrib.devRole')) + ' — ' + esc(t('contrib.devDesc')) + '</small></span><span class="it-tag">' + esc(t('contrib.tagDev')) + '</span></div>' +
      '</div>' +
      '<p class="sh-h">' + esc(t('contrib.teamTitle')) + '</p>' +
      '<p class="sh-p">' + esc(t('contrib.teamSub')) + '</p>' +
      '<div class="sh-listcard">' + crewHtml + '</div>' +
      '<div class="sh-listcard">' +
        '<div class="sh-item"><span class="row-ico"><span data-icon="shield"></span></span><span><b>' + esc(t('contrib.waRole')) + '</b><small>' + esc(t('contrib.waDesc')) + '</small></span><span class="it-tag">' + esc(t('contrib.tagData')) + '</span></div>' +
      '</div>' +
      '<div class="sh-quote">' + esc(t('contrib.thanks')) + '</div>' +
      '<p class="sh-p center fx-foot">dentsu_cek · ' + APP_VERSION + '</p>';
    paintIcons(body);
  };

  SHEETS.help = function () {
    setSheetShell(t('help.title'), sheetOpts);
    const body = sheetBody();
    let html = '';
    for (let i = 1; i <= 5; i++) {
      html += '<p class="sh-h">' + esc(t('help.q' + i)) + '</p><p class="sh-p">' + esc(t('help.a' + i)) + '</p>';
    }
    html += '<div class="sh-quote">' + esc(t('help.feedback')) + '</div>' +
      '<button class="sh-btn" type="button" id="helpSupportBtn">' + esc(t('help.btnSupport')) + '</button>' +
      '<a class="sh-btn wa" href="' + DEV_WHATSAPP + '" target="_blank" rel="noopener">' + IC.wa + '<span>' + esc(t('help.btnDev')) + '</span></a>';
    body.innerHTML = html;
    $('helpSupportBtn').onclick = () => {
      closeSheet();
      const sb = $('supportBtn');
      if (sb) sb.click();
    };
  };

  SHEETS.privacy = function () {
    setSheetShell(t('privacy.title'), sheetOpts);
    sheetBody().innerHTML =
      '<p class="sh-p">' + esc(t('privacy.intro')) + '</p>' +
      '<p class="sh-h">' + esc(t('privacy.h1')) + '</p><p class="sh-p">' + esc(t('privacy.p1')) + '</p>' +
      '<p class="sh-h">' + esc(t('privacy.h2')) + '</p><p class="sh-p">' + esc(t('privacy.p2')) + '</p>' +
      '<p class="sh-h">' + esc(t('privacy.h3')) + '</p><p class="sh-p">' + esc(t('privacy.p3')) + '</p>' +
      '<p class="sh-note">' + esc(t('privacy.localNote')) + '</p>';
  };

  SHEETS.policy = function () {
    setSheetShell(t('policy.title'), sheetOpts);
    const body = sheetBody();
    let html = '<p class="sh-note">' + esc(t('policy.updated')) + '</p>';
    for (let i = 1; i <= 7; i++) {
      html += '<p class="sh-h">' + esc(t('policy.h' + i)) + '</p><p class="sh-p">' + esc(t('policy.p' + i)) + '</p>';
    }
    html += '<a class="sh-btn wa" href="' + DEV_WHATSAPP + '" target="_blank" rel="noopener">' + IC.wa + '<span>' + esc(t('help.btnDev')) + '</span></a>';
    body.innerHTML = html;
  };

  SHEETS.appinfo = function () {
    setSheetShell(t('appinfo.title'), sheetOpts);
    const rows = [
      ['kv.name', 'kv.v.name'], ['kv.version', APP_VERSION], ['kv.dev', 'kv.v.dev'], ['kv.type', 'kv.v.type'],
      ['kv.compat', 'kv.v.compat'], ['kv.langs', 'kv.v.langs'], ['kv.check', 'kv.v.check'], ['kv.theme', 'kv.v.theme'],
    ];
    let html = '<p class="sh-p">' + esc(t('appinfo.intro')) + '</p><dl class="sh-kv">';
    rows.forEach((r) => {
      const val = r[0] === 'kv.version' ? r[1] : t(r[1]);
      html += '<dt>' + esc(t(r[0])) + '</dt><dd>' + esc(val) + '</dd>';
    });
    html += '</dl><p class="sh-note">' + esc(t('appinfo.v20')) + '</p>';
    sheetBody().innerHTML = html;
  };

  SHEETS.about = function () {
    setSheetShell(t('about.title'), sheetOpts);
    sheetBody().innerHTML =
      '<div class="sh-hero"><div class="sh-ico gold">' + IC.crown + '</div><p class="fx-kicker" dir="ltr">' + esc(t('about.kicker')) + '</p><p class="sh-title" dir="ltr">dentsu_cek · ' + APP_VERSION + '</p></div>' +
      '<p class="sh-p">' + esc(t('about.p1')) + '</p>' +
      '<p class="sh-p">' + esc(t('about.p2')) + '</p>' +
      '<div class="sh-quote">' + esc(t('about.quote')) + '</div>' +
      '<a class="sh-btn wa" href="' + DEV_WHATSAPP + '" target="_blank" rel="noopener">' + IC.wa + '<span>' + esc(t('about.wa')) + '</span></a>' +
      '<a class="sh-btn ghost" href="' + DEV_CHANNEL + '" target="_blank" rel="noopener">' + esc(t('about.channel')) + '</a>' +
      '<button class="sh-btn ghost" type="button" id="aboutShareBtn">' + esc(t('about.share')) + '</button>';
    $('aboutShareBtn').onclick = () => shareApp();
  };

  /* ===================== dev app piece =====================
   * Réservé au développeur : code de sécurité demandé à chaque session.
   * Une fois déverrouillé (session seulement), « get piece » ajoute 500 pièces par clic. */
  SHEETS.devpiece = function () {
    setSheetShell(t('dev.title'), sheetOpts);
    const body = sheetBody();

    if (devUnlocked) {
      body.innerHTML =
        '<div class="sh-hero">' +
          '<span class="acc-step-tag">' + esc(t('dev.ok')) + '</span>' +
          '<div class="sh-ico gold">' + IC.key + '</div>' +
          '<p class="sh-title">' + esc(t('dev.title')) + '</p>' +
          '<p class="sh-p center">' + esc(t('dev.getSub')) + '</p>' +
        '</div>' +
        '<button class="sh-btn gold" type="button" id="devGetBtn">' + IC.crown + '<span>' + esc(t('dev.get')) + '</span></button>' +
        '<button class="sh-btn bcast" type="button" id="devBcastBtn">' + IC.bell + '<span>' + esc(t('dev.broadcast')) + '</span></button>' +
        '<p class="sh-note">' + esc(t('dev.sessionNote')) + '</p>';
      $('devGetBtn').onclick = () => {
        S.coins = Math.max(0, Math.floor(S.coins + DEV_PIECE_GAIN));
        save();
        renderRewards();
        bumpBalance();
        notify(t('dev.added'));
      };
      $('devBcastBtn').onclick = () => { bcImage = ''; openSheet('broadcast', { back: true }); };
      return;
    }

    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico gold">' + IC.lock + '</div>' +
        '<p class="sh-p center">' + esc(t('dev.sub')) + '</p>' +
      '</div>' +
      '<div class="sh-field">' +
        '<label for="devCode">' + esc(t('dev.code')) + '</label>' +
        '<input id="devCode" type="password" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="32" placeholder="' + esc(t('dev.codePh')) + '">' +
      '</div>' +
      '<p class="sh-err" id="devErr" role="alert"></p>' +
      '<button class="sh-btn gold" type="button" id="devConfirmBtn">' + esc(t('dev.confirm')) + '</button>';
    const input = $('devCode');
    const err = $('devErr');
    const tryUnlock = () => {
      if (input.value === DEV_PIECE_CODE) {
        devUnlocked = true;
        renderSheet();
        notify(t('dev.unlocked'));
      } else {
        err.textContent = t('dev.wrong');
        try { input.select(); } catch (e) {}
      }
    };
    $('devConfirmBtn').onclick = tryUnlock;
    input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); tryUnlock(); } });
    setTimeout(() => { try { input.focus(); } catch (e) {} }, 60);
  };

  /* ===================== Broadcast (messages du développeur) =====================
   * Le développeur (dev app piece → BROADCAST) envoie un texte + image éventuelle.
   * Le message est stocké par le bot Railway ; l'app le récupère via /api/broadcast,
   * l'affiche en feuille de message et envoie aussi une notification système si
   * les notifications sont activées. Sans autorisation, la feuille s'affiche
   * quand même à l'ouverture de l'app. */
  let bcImage = '';
  let bcBusy = false;
  let bcLastFetch = 0;
  let bcPending = null;

  function shrinkImage(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type || '')) { reject(new Error('bad_image')); return; }
      if (file.size > 8 * 1024 * 1024) { reject(new Error('image_too_large')); return; }
      const fr = new FileReader();
      fr.onerror = () => reject(new Error('bad_image'));
      fr.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error('bad_image'));
        img.onload = () => {
          try {
            const nw = img.naturalWidth || 900;
            const nh = img.naturalHeight || 600;
            const scale = Math.min(1, 900 / nw);
            const w = Math.max(1, Math.round(nw * scale));
            const h = Math.max(1, Math.round(nh * scale));
            const cv = document.createElement('canvas');
            cv.width = w; cv.height = h;
            const cx = cv.getContext('2d');
            cx.fillStyle = '#ffffff';
            cx.fillRect(0, 0, w, h);
            cx.drawImage(img, 0, 0, w, h);
            let url = cv.toDataURL('image/jpeg', 0.82);
            if (url.length > 2400000) url = cv.toDataURL('image/jpeg', 0.6);
            if (url.length > 2600000) { reject(new Error('image_too_large')); return; }
            resolve(url);
          } catch (e) { reject(new Error('bad_image')); }
        };
        img.src = String(fr.result || '');
      };
      fr.readAsDataURL(file);
    });
  }

  SHEETS.broadcast = function () {
    setSheetShell(t('bc.title'), sheetOpts);
    const body = sheetBody();
    const imgIco = svg('<rect x="3" y="5" width="18" height="14" rx="2.5"/><circle cx="8.5" cy="10" r="1.6"/><path d="m4 17 5-4.5 4 3.5 3-2.5 4 3.5"/>');
    body.innerHTML =
      '<div class="sh-hero">' +
        '<div class="sh-ico gold">' + IC.bell + '</div>' +
        '<p class="sh-p center">' + esc(t('bc.sub')) + '</p>' +
      '</div>' +
      '<div class="sh-field">' +
        '<label for="bcText">' + esc(t('bc.textLabel')) + '</label>' +
        '<textarea id="bcText" class="sh-textarea" rows="5" maxlength="1500" dir="auto" placeholder="' + esc(t('bc.textPh')) + '"></textarea>' +
      '</div>' +
      '<div class="sh-field bc-field-img">' +
        '<label>' + esc(t('bc.imgLabel')) + '</label>' +
        '<input id="bcFile" class="bc-file" type="file" accept="image/*">' +
        '<label class="bc-import" for="bcFile">' + imgIco + '<span>' + esc(t('bc.imgPick')) + '</span></label>' +
        '<div class="bc-prev" id="bcPrev" hidden>' +
          '<img id="bcPrevImg" alt="">' +
          '<button class="bc-del" type="button" id="bcImgDel" aria-label="' + esc(t('bc.imgRemove')) + '">✕</button>' +
        '</div>' +
      '</div>' +
      '<p class="sh-err" id="bcErr" role="alert"></p>' +
      '<button class="sh-btn bcast" type="button" id="bcSend">' + esc(t('bc.send')) + '</button>' +
      '<p class="sh-note">' + esc(t('bc.note')) + '</p>';
    const textEl = $('bcText');
    const fileEl = $('bcFile');
    const prev = $('bcPrev');
    const prevImg = $('bcPrevImg');
    const errEl = $('bcErr');
    const sendBtn = $('bcSend');
    if (bcImage) { prev.hidden = false; prevImg.src = bcImage; }
    fileEl.onchange = () => {
      const f = fileEl.files && fileEl.files[0];
      if (!f) return;
      errEl.textContent = '';
      shrinkImage(f).then((url) => {
        bcImage = url;
        prevImg.src = url;
        prev.hidden = false;
      }).catch((e) => {
        fileEl.value = '';
        errEl.textContent = t((e && e.message === 'image_too_large') ? 'bc.errImgBig' : 'bc.errImg');
      });
    };
    $('bcImgDel').onclick = () => { bcImage = ''; fileEl.value = ''; prev.hidden = true; prevImg.removeAttribute('src'); };
    sendBtn.onclick = () => {
      if (sendBtn.disabled) return;
      const text = textEl.value.trim();
      if (!text) { errEl.textContent = t('bc.errText'); textEl.focus(); return; }
      errEl.textContent = '';
      sendBtn.disabled = true;
      sendBtn.textContent = t('bc.sending');
      apiPost('api/broadcast', { code: DEV_PIECE_CODE, text: text, image: bcImage || undefined }).then((r) => {
        if (!currentSheet) return;
        if (r && r.ok === true) {
          if (r.item && r.item.id) { S.bcastSeen = r.item.id; save(); }
          bcImage = '';
          notify(t('bc.sent'));
          closeSheet();
          return;
        }
        sendBtn.disabled = false;
        sendBtn.textContent = t('bc.send');
        const e = r && r.error;
        if (e === 'bad_code') errEl.textContent = t('dev.wrong');
        else if (e === 'text_too_long') errEl.textContent = t('bc.errLong');
        else if (e === 'image_too_large') errEl.textContent = t('bc.errImgBig');
        else if (e === 'bad_image') errEl.textContent = t('bc.errImg');
        else if (e === 'bad_text') errEl.textContent = t('bc.errText');
        else errEl.textContent = t('bc.errSend');
      });
    };
  };

  function bcDate(at) {
    try {
      const d = new Date(Number(at) || Date.now());
      return d.toLocaleDateString() + ' · ' + pad2(d.getHours()) + ':' + pad2(d.getMinutes());
    } catch (e) { return ''; }
  }

  SHEETS.broadcastView = function () {
    setSheetShell(t('bc.inTitle'), sheetOpts);
    const it = sheetOpts.data || {};
    const body = sheetBody();
    body.innerHTML =
      '<div class="sh-hero">' +
        '<span class="acc-step-tag">' + esc(t('bc.inTag')) + '</span>' +
        '<div class="sh-ico gold">' + IC.bell + '</div>' +
        '<p class="sh-title">dentsu_cek</p>' +
        '<p class="sh-hint center">' + esc(bcDate(it.at)) + '</p>' +
      '</div>' +
      (it.image ? '<div class="bc-pic"><img src="' + esc(it.image) + '" alt=""></div>' : '') +
      '<p class="sh-p bc-msg" dir="auto">' + esc(it.text || '').replace(/\n/g, '<br>') + '</p>' +
      '<button class="sh-btn" type="button" id="bcOkBtn">' + esc(t('bc.ok')) + '</button>';
    $('bcOkBtn').onclick = () => closeSheet();
  };

  function bcSystemNotify(it) {
    try {
      if (!S.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
      const opts = {
        body: String(it.text || '').slice(0, 200),
        icon: 'icons/icon-192-v19.png',
        badge: 'icons/icon-192-v19.png',
        tag: 'dentsu_cek_bc_' + it.id,
      };
      if (navigator.serviceWorker && navigator.serviceWorker.ready) {
        navigator.serviceWorker.ready.then((reg) => { try { reg.showNotification('dentsu_cek', opts); } catch (e) {} }).catch(() => {});
        return;
      }
      new Notification('dentsu_cek', opts);
    } catch (e) {}
  }

  function showBroadcast(it) {
    if (!it || !it.id) return;
    if (currentSheet || banDoneShown) { bcPending = it; return; }
    const fx = $('banFx'); if (fx && !fx.hidden) { bcPending = it; return; }
    openSheet('broadcastView', { back: false, data: { id: it.id, text: it.text, image: it.image || '', at: it.at } });
  }

  function checkBroadcast() {
    if (bcBusy || navigator.onLine === false) return;
    const now = Date.now();
    if (now - bcLastFetch < 15000) return;
    bcBusy = true;
    bcLastFetch = now;
    fetch('api/broadcast', { cache: 'no-store' }).then((r) => r.json().catch(() => null)).then((d) => {
      bcBusy = false;
      if (!d || d.ok !== true || !d.item || !d.item.id) return;
      if (d.item.id === S.bcastSeen) return;
      const it = d.item;
      S.bcastSeen = it.id;
      save();
      bcSystemNotify(it);
      showBroadcast(it);
    }).catch(() => { bcBusy = false; });
  }

  /* ===================== Partage ===================== */
  async function shareApp() {
    const text = t('share.text') + ' ' + SHARE_URL;
    try {
      if (navigator.share) {
        await navigator.share({ title: 'dentsu_cek', text: t('share.text'), url: SHARE_URL });
        return;
      }
    } catch (e) {
      if (e && e.name === 'AbortError') return;
    }
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        notify(t('share.toast'));
        return;
      }
    } catch (e) {}
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      notify(ok ? t('share.toast') : t('share.fail'));
    } catch (e) { notify(t('share.fail')); }
  }

  /* ===================== Thème clair / sombre ===================== */
  function applyTheme(theme) {
    const light = theme === 'light';
    S.theme = light ? 'light' : 'dark';
    save();
    document.body.classList.toggle('light', light);
    document.documentElement.classList.toggle('light', light);
    const sw = $('themeSwitch');
    if (sw) sw.setAttribute('aria-checked', light ? 'true' : 'false');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', light ? '#f3f5f7' : '#17212b');
  }

  /* ===================== Notifications ===================== */
  function paintNotif() {
    const sw = $('notifSwitch');
    if (sw) sw.setAttribute('aria-checked', S.notif ? 'true' : 'false');
  }
  function toggleNotif() {
    if (S.notif) {
      S.notif = false;
      save();
      paintNotif();
      notify(t('notif.off'));
      return;
    }
    if (!('Notification' in window)) {
      notify(t('notif.unsupported'));
      return;
    }
    if (Notification.permission === 'denied') {
      notify(t('notif.denied'));
      return;
    }
    const enable = () => {
      S.notif = true;
      save();
      paintNotif();
      notify(t('notif.on'));
    };
    if (Notification.permission === 'granted') { enable(); return; }
    try {
      const p = Notification.requestPermission(enable);
      if (p && p.catch) p.catch(() => notify(t('notif.denied')));
    } catch (e) { notify(t('notif.denied')); }
  }

  /* ===================== Langue ===================== */
  function applyLang(lang) {
    if (!I18N[lang]) lang = 'fr';
    LANG = lang;
    S.lang = lang;
    save();
    const rtl = lang === 'ur';
    document.documentElement.lang = lang;
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = t(el.getAttribute('data-i18n'));
    });
    document.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = t(el.getAttribute('data-i18n-html'));
    });
    document.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', t(el.getAttribute('data-i18n-aria')));
    });
    document.title = t('meta.title');
    const langVal = $('langVal');
    if (langVal) langVal.textContent = LANG_NAMES[lang].label;
    const openBadge = document.querySelector('#devSupportBtn .q-badge');
    if (openBadge) openBadge.textContent = t('set.open');
    const vidTitle = document.querySelector('#videoWrap .sheet-title');
    if (vidTitle) vidTitle.textContent = t('video.title');
    renderRewards();
    paintLoginButton();
    paintNotif();
    if (currentSheet) renderSheet();
  }

  /* ===================== Visionneuse des étapes pub ===================== */
  function openZoom(step) {
    const wrap = $('zoom');
    const box = $('zoomBox');
    if (!wrap || !box) return;
    const art = '<span class="ad-art art-' + step + '" aria-hidden="true">' +
      (step === 1 ? '<span class="ad-art-skip">' + esc(t('zoom.skip')) + '</span>' : step === 2 ? '<span class="ad-art-play">▶</span>' : '<span class="ad-art-coin">🪙</span>') + '</span>';
    box.innerHTML = art +
      '<span class="step-pill">' + esc(t('zoom.step')) + ' ' + step + '</span>' +
      '<span class="step-title">' + esc(t('rewards.step' + step)) + '</span>' +
      '<span class="step-desc">' + esc(t('rewards.step' + step + 'd')) + '</span>' +
      '<button class="zoom-close" type="button">' + esc(t('video.close')) + '</button>';
    wrap.hidden = false;
    box.querySelector('.zoom-close').onclick = (e) => { e.stopPropagation(); wrap.hidden = true; };
  }

  /* ===================== Câblage des événements ===================== */
  function bind() {
    paintIcons();
    // Retour dans l’app depuis Telegram : tentative de collage automatique du code.
    document.addEventListener('visibilitychange', autoPasteAccCode);
    window.addEventListener('focus', autoPasteAccCode);
    document.querySelectorAll('#tabbar .tab').forEach((b) => {
      b.addEventListener('click', () => showTab(b.getAttribute('data-tab')));
    });
    bindPair();
    bindBugMenu();
    applyFuseMode();
    // Spotlight : halo recalculé après rotation / redimensionnement.
    let glowRaf = null;
    window.addEventListener('resize', () => {
      if (glowRaf) cancelAnimationFrame(glowRaf);
      glowRaf = requestAnimationFrame(moveTabGlow);
    });

    const balEarn = $('balEarnBtn');
    if (balEarn) balEarn.onclick = () => openVideo();

    const claimBtn = $('claimBtn');
    if (claimBtn) claimBtn.onclick = claimDaily;

    const vbtn = $('videoDoubleBtn');
    if (vbtn) vbtn.onclick = openVideo;

    document.querySelectorAll('.ad-step').forEach((b) => {
      b.addEventListener('click', () => openZoom(Number(b.getAttribute('data-step')) || 1));
    });
    const zoom = $('zoom');
    if (zoom) zoom.addEventListener('click', () => { zoom.hidden = true; });

    // Setting : interrupteurs
    const themeSw = $('themeSwitch');
    if (themeSw) themeSw.onclick = () => {
      const light = !document.body.classList.contains('light');
      applyTheme(light ? 'light' : 'dark');
      notify(t(light ? 'theme.lightToast' : 'theme.darkToast'));
    };
    const notifSw = $('notifSwitch');
    if (notifSw) notifSw.onclick = toggleNotif;

    // Setting : lignes avec sous-page
    document.querySelectorAll('.set-row[data-sub]').forEach((row) => {
      row.addEventListener('click', () => openSheet(row.getAttribute('data-sub'), { back: true }));
    });

    // Setting : actions directes
    document.querySelectorAll('.set-row[data-action]').forEach((row) => {
      row.addEventListener('click', () => {
        const act = row.getAttribute('data-action');
        if (act === 'share') { shareApp(); return; }
        if (act === 'dev') { window.open(DEV_WHATSAPP, '_blank', 'noopener'); return; }
        if (act === 'update') { const u = $('updateBtn'); if (u) u.click(); return; }
        if (act === 'support') { const s = $('supportBtn'); if (s) s.click(); return; }
      });
    });

    // Feuille générique
    const back = $('sheetBack');
    const close = $('sheetClose');
    if (back) back.onclick = () => closeSheet();
    if (close) close.onclick = () => closeSheet();
    const sheet = $('sheet');
    if (sheet) sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });

    // Vidéo
    const vClose = $('videoClose');
    if (vClose) vClose.onclick = () => closeVideo();
    if (videoWrap) videoWrap.addEventListener('click', (e) => { if (e.target === videoWrap) closeVideo(); });

    // Login
    const loginBtn = $('loginBtn');
    if (loginBtn) loginBtn.onclick = () => openSheet('login', { back: false });

    // Setting : chevron retour (comme une barre d'app native) → retour à Home
    const setBack = $('setBack');
    if (setBack) setBack.onclick = () => showTab('home');

    // BAN WHATSAPP : on remplace le comportement hérité d'app.js (s'il existe)
    const ban = $('prem');
    if (ban) {
      ban.onclick = () => { if (premDone) endPremium(true); };
    }

    // BAN WHATSAPP : page dédiée (numéro + bouton BAN → animation simulée)
    if (banCc && banNum) {
      const digits = (el, max) => el.addEventListener('input', () => {
        el.value = el.value.replace(/\D/g, '').slice(0, max);
        paintBanReady();
      });
      digits(banCc, 4);
      digits(banNum, 14);
      const row = $('ccBox');
      if (row) {
        [banCc, banNum].forEach((el) => {
          el.addEventListener('focus', () => row.classList.add('focus'));
          el.addEventListener('blur', () => row.classList.remove('focus'));
        });
      }
      banCc.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); banNum.focus(); } });
      banNum.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); onBanGo(); } });
    }
    if (banGo) banGo.onclick = onBanGo;
    const reportBtn = $('reportBtn');
    if (reportBtn) {
      // Vrai lien : si le numéro est valide, le href wa.me s'ouvre tout seul.
      // Si href="#" (numéro invalide), on empêche la navigation et on affiche
      // la feuille guide avec le message « entre un numéro valide ».
      reportBtn.addEventListener('click', (e) => {
        const href = reportBtn.getAttribute('href') || '#';
        if (href === '#' || href === '') { e.preventDefault(); openReport(); }
      });
      paintReportLink();
    }
    const banFxClose = $('banFxClose');
    if (banFxClose) banFxClose.onclick = () => leaveBanFx();
    const banFxReload = $('banFxReload');
    if (banFxReload) banFxReload.onclick = () => {
      closeBanFx();
      updateTabAccess();
      openSheet('ban', { mode: 'auto', back: false });
    };
    const banFxEl = $('banFx');
    if (banFxEl) banFxEl.addEventListener('click', (e) => { if (e.target === banFxEl && banDoneShown) leaveBanFx(); });
    paintBanReady();

    // Échap : fermer l'élément ouvert le plus haut
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape') return;
      const bfx = $('banFx');
      if (bfx && !bfx.hidden) { if (banDoneShown) leaveBanFx(); return; }
      if (zoom && !zoom.hidden) { zoom.hidden = true; return; }
      if (videoWrap && !videoWrap.hidden) { closeVideo(); return; }
      if (premDone) { endPremium(true); return; }
      if (currentSheet) closeSheet();
    });
  }

  /* ===================== Démarrage ===================== */
  function init() {
    // Les pièces, la langue, le thème… sont propres à l'appareil.
    document.documentElement.lang = LANG;
    document.documentElement.dir = LANG === 'ar' ? 'rtl' : 'ltr';
    document.body.classList.toggle('light', S.theme === 'light');
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', S.theme === 'light' ? '#f3f5f7' : '#0b0c0f');

    bind();
    applyLang(LANG);
    applyTheme(S.theme);
    paintNotif();
    paintLoginButton();
    showTab('home');
    requestAnimationFrame(moveTabGlow);

    // Hors ligne : bandeau visible dès que le réseau manque, masqué dès qu'il revient.
    paintOffline();
    window.addEventListener('online', paintOffline);
    window.addEventListener('offline', paintOffline);

    // Broadcast : message du développeur affiché à l'ouverture, puis vérifié régulièrement
    // (et au retour au premier plan / au retour du réseau).
    setTimeout(checkBroadcast, 1800);
    setInterval(checkBroadcast, 60000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) checkBroadcast(); });
    window.addEventListener('focus', checkBroadcast);
    window.addEventListener('online', () => { bcLastFetch = 0; checkBroadcast(); });

    // Le bouton BAN WHATSAPP de Setting est piloté ici : compte obligatoire, puis recharge ou page BAN.
    const banBtn = document.getElementById('banWaBtn');
    if (banBtn) {
      banBtn.onclick = () => {
        if (!requireAccount()) return;
        showTab('home'); setFuseMode('ban');
      };
    }

    // Premier lancement : choix de la langue, affiché une seule fois.
    const langPick = $('langPick');
    if (langPick && !S.langChosen) {
      langPick.hidden = false;
      langPick.querySelectorAll('[data-pick]').forEach((b) => {
        b.addEventListener('click', () => {
          const code = b.getAttribute('data-pick');
          if (!LANG_NAMES[code]) return;
          applyLang(code);
          S.langChosen = true;
          save();
          langPick.hidden = true;
          notify(t('lang.toast', { name: LANG_NAMES[code].label }));
        });
      });
    }

    // API minimale pour app.js (vérification d'un numéro : compte obligatoire).
    window.DentsuApp = {
      isVerified: isVerified,
      openLogin: () => openSheet('login', { back: false }),
      requireAccount: requireAccount,
    };
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
