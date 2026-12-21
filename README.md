# dentsu_cek — V20.4.1

PWA de vérification de numéros WhatsApp, consultable **hors ligne**, en 4 langues : **français / English / العربية (RTL) / Español**.

- **Onglets** (traduits) : Accueil · BAN WHATS · Récompenses · Paramètres.
- **Accueil** : VÉRIFIER un numéro WhatsApp (source `wa.me` via `/api/check`). Login (nom + n°) uniquement sur Paramètres.
- **BAN WHATS** : saisir un indicatif + un numéro puis BANNIR → animation simulée (aucun signalement réel à Meta).
- **Récompenses** : pièces 🪙, présence quotidienne 7 jours, vidéo bonus +100 (3×/jour).
- **Paramètres** : mise à jour, support développeur, BAN WHATSAPP (500 pièces, Premium), langue, mode clair, notifications, partage, aide, à propos.
- **Langues** : chaque langue n’utilise que ses propres mots (sauf marques). Textes statiques : `data-i18n` dans `index.html` ; textes dynamiques : `L()` dans `app.js` ; dictionnaires de 274 clés dans `ui-i18n.js`.

## Fichiers

`index.html` (structure) · `style.css` (thème sombre/clair, RTL) · `app.js` (vérification, PWA, `APP_VERSION`) · `ui.js` (onglets, animation BAN, réglages) · `ui-i18n.js` (traductions) · `sw.js` (cache hors ligne) · `manifest.webmanifest` · `api/check.js` + `src/worker.js` (service `/api/check`).

## Mise à jour

- Chaque mise à jour change la version : `bash scripts/bump-dentsu-version.sh V20.x.y` (met à jour `app.js`, `ui.js`, `sw.js`, `index.html`).
- « Vérifier les mises à jour » compare `APP_VERSION` au `sw.js` en ligne et propose d’installer la nouvelle version.

Dev : NatsuTech’s / Alva’sDev 🇨🇬
