# dentsu_cek — V20.4.0

PWA de vérification de numéros WhatsApp, consultable **hors ligne**, en 4 langues :
**français / English / العربية (RTL) / Español**. La barre du bas et tous les textes suivent la langue
choisie : Accueil / BAN WHATS / Récompenses / Paramètres (Home / BAN WHATS / Rewards / Settings,
Inicio / BAN WHATS / Recompensas / Ajustes, الرئيسية / BAN WHATS / المكافآت / الإعدادات).

- **HOME** : vérification du numéro (bouton VÉRIFIER, traduit), Login local (nom + n° WhatsApp). Le logo WhatsApp est
  affiché au centre, le bouton VÉRIFIER juste en dessous (plus de texte « gagne des pièces »). Le bouton
  Login n'apparaît en haut à droite que sur **Setting**.
- **BAN WHATS** : page dédiée — saisie d'un numéro WhatsApp (indicatif + numéro, comme sur Home) et
  bouton traduit **BANNIR / BAN / BANEAR / احظر** qui lance une **animation simulée** : carte 3D qui se
  retourne (`banx.w1..w5`), journal de script (10 lignes `banx.log`), barre de progression, puis panneau
  « BANNI · SCRIPT LANCÉ » avec compte à rebours 02:59. **Aucun signalement réel n'est envoyé à Meta et
  aucun numéro n'est banni.** Accessible sans pièces ; le coût de 500 pièces et le flux Premium +
  contact dev restent dans Setting.
- **REWARDS** : pièces 🪙, check-in quotidien 7 jours (D1..D7 : +20/+25/+30/+35/+45/+60/+100), vidéo
  bonus **+100** (3×/jour, `REWARD_VIDEO_URL`, récompense à la fin de la lecture), 3 étapes compactes
  avec icônes SVG.
- **Langues** : chaque langue ne contient que ses propres mots (hors marques : dentsu_cek, WhatsApp,
  Meta, NatsuTech’s / Alva’sDev, PWA, wa.me, `/api/check`, catbox.moe, BAN WHATS, VIP). Les textes
  statiques passent par `data-i18n` / `data-i18n-html` / `data-i18n-aria` (appliqués par `applyLang`),
  ceux écrits par `app.js` par `L(cle)` ; les noms de pays par `Intl.DisplayNames` (`countryName`).
  Le titre de l’onglet suit aussi la langue (`meta.title`). Les dictionnaires `fr / en / ar / es` de
  `ui-i18n.js` ont les mêmes 274 clés (vérifié par script).
- **SETTING** : liste native groupée — Mise à jour, Support développeur, BAN WHATSAPP 🩸 (500 pièces →
  animation Premium → écran de succès + lien WhatsApp du dev), Langue (FR / EN / AR RTL / ES), Mode
  clair, Notifications, Partage, Contributeurs, Rejoindre le Dev, Aide, Confidentialité, Politique,
  Vérifier les mises à jour, Version, Infos, À propos, Support. Chaque ligne `data-sub` ouvre sa
  sous-page (`SHEETS` dans `ui.js`).
- **Hors ligne** : l'app s'ouvre et reste consultable sans Internet (Home, BAN WHATS, Rewards, Setting,
  langues, thème). Un bandeau « 📴 Hors ligne · consultation seule » apparaît quand le réseau manque.
  Seules la vérification d'un numéro (`/api/check`, message « Hors ligne : la vérification a besoin
  d'Internet ») et la lecture de la vidéo bonus ont besoin de la connexion.

## Fichiers

- `index.html` : coquille (pages, tabbar, overlays, sheets, `#page-ban`, `#banFx`, `#offlineBar`).
- `style.css` : thème sombre, thème clair (`body.light`), RTL, responsive PC/mobile, liste Setting
  native, page BAN et animation `#banFx`.
- `app.js` : vérification (`/api/check`, repli sur le domaine officiel), scan, garde hors ligne,
  PWA, mise à jour, intro skippable, `APP_VERSION` ; `curLang()`, `L(cle, vars)`, `countryName()`,
  `offlineMessage()` pour tous les textes dynamiques.
- `ui-i18n.js` : traductions fr / en / ar / es (`window.DENTSU_I18N`), clés `tab.*` (onglets), `menu.*`,
  `home.check`, `chk.*`, `res.*`, `banx.*` (dont `banx.w1..w5` et `banx.log`), `intro.*`, `sup.*`,
  `about2.*`, `upd.*`, `toast.*`, `meta.title`, `offline.*`.
- `ui.js` : logique (onglets, page BAN + animation `startBanFx`, Rewards, Setting, Login, BAN, vidéo
  bonus, thème, langues, bandeau hors ligne).
- `sw.js` : précache de tous les assets (app, `manifest.webmanifest`, logo, icônes) ; navigation :
  réseau d'abord puis `index.html` en cache ; assets : cache d'abord + mise à jour en arrière-plan ;
  `/api/` jamais mis en cache.
- `manifest.webmanifest` : nom `dentsu_cek`.
- `api/check.js`, `src/worker.js` : service `/api/check`.

## Mise à jour de l'app

- **Chaque mise à jour change la version** : `APP_VERSION` dans `app.js` (et `ui.js`), `CACHE` dans
  `sw.js` (format `dentsu-cek-V…`). Outil : `bash scripts/bump-dentsu-version.sh V20.x.y`.
- « Vérifier les mises à jour » compare `APP_VERSION` au `sw.js` en ligne ; si une version plus récente
  existe, l'app propose de l'installer (vide caches + recharge).
- La version affichée (Home, Setting, feuilles) vient de `[data-ver]`, rempli par le JS : rien à
  modifier dans `index.html` à la main.

| Constante (`ui.js` / `app.js`) | Rôle | Valeur |
| --- | --- | --- |
| `REWARD_VIDEO_URL` | vidéo bonus +100 | `https://files.catbox.moe/nr9siz.mp4` |
| `VIDEO_REWARD` | pièces par vidéo | `100` |
| `VIDEO_DAILY_MAX` | vidéos bonus par jour | `3` |
| `BAN_PRICE` | coût de BAN WHATSAPP | `500` |
| `BAN_FX_DONE_AT` | durée de l'animation BAN (ms) | `6400` |
| `VERCEL_HOST` | domaine officiel | `dentsu-cek-ban.vercel.app` |

Dev : NatsuTech’s / Alva’sDev 🇨🇬
