# dentsu_cek — V20.7.4

PWA de vérification de numéros WhatsApp, consultable **hors ligne**, en 10 langues : **Français, English, Português 🇧🇷, Español, Bahasa Indonesia, Deutsch, Kreyòl ayisyen, اردو Pakistan (RTL), 日本語, Lingála** (3 complètes fr/en/es alignées, 7 partielles avec repli automatique sur l’anglais puis le français).

- **Onglets** (traduits) : Accueil · BAN WHATSAPP · Récompenses · Paramètres.
- **Premier lancement** : choix de la langue (10 langues) avant l’intro « WELCOME… » ; modifiable dans Paramètres.
- **Compte obligatoire** : nom + numéro WhatsApp + code à 6 chiffres reçu sur WhatsApp (bouton « Copier », 5 min, 3 essais, 1 demande/min). Sans compte vérifié : VÉRIFIER, BAN WHATSAPP, présence et vidéos ouvrent la création de compte.
- **Accueil** : VÉRIFIER un numéro WhatsApp (source `wa.me` via `/api/check`).
- **BAN WHATSAPP** : l’onglet est **toujours visible**. Sans compte → création de compte. Avec un compte vérifié, la page s’ouvre ; BANNIR refuse tant qu’il n’y a pas **500 pièces = 3 bannissements** et propose : regarder des vidéos, contacter le dev (méthode premium) ou saisir le **code premium** (le même que « dev app piece », connu du développeur uniquement). Chaque ban consomme 1 crédit ; l’animation est simulée (aucun signalement réel à Meta).
- **Récompenses** : solde en badge en haut à droite, pièces 🪙, présence quotidienne 7 jours, vidéo bonus +50 (3×/jour).
- **Paramètres** : mise à jour, assistance, BAN WHATSAPP, langue, mode clair, notifications, partage, **Remerciements** (dev NatsuTech’s / Alva’sDev + équipe dev : Varnox Tech, Trashcore, James Dev), aide, **dev app piece** (code de sécurité → « get piece » : +500 pièces par clic, session seulement), confidentialité, à propos.
- **Langues** : dictionnaires dans `ui-i18n.js` (fr/en/es alignés) + packs partiels pt/id/de/ht/ur/ja/ln (126 clés). Textes statiques : `data-i18n` dans `index.html` ; textes dynamiques : `L()` dans `app.js` / `t()` dans `ui.js`.

## Vérification WhatsApp (bot Railway)

- Dossier **`bot/`** : bot Telegram + WhatsApp (Baileys) à déployer sur Railway (Root Directory `bot`, volume `/app/auth`, variable `AUTH_DIR=/app/auth`).
- Variables du bot : `TELEGRAM_BOT_TOKEN`, `ADMIN_TELEGRAM_ID`, `BOT_SHARED_SECRET`.
- Commande admin Telegram : `/reqpair 242xxxx` → associe **un seul** numéro WhatsApp à la fois (remplace le précédent), anti-ban (délais, plafond, `onWhatsApp` avant envoi, pas de bulk). Le bot envoie les codes à 6 chiffres aux numéros à vérifier.
- Codes stockés **en mémoire** dans le bot (source de vérité) ; perdus au redémarrage. Valables 5 min, 3 essais, 1 demande/min/numéro.
- Routes Vercel : `POST /api/send-code` et `POST /api/verify-code` (proxy vers `BOT_URL` avec `x-bot-secret`). Variables Vercel : `BOT_URL`, `BOT_SHARED_SECRET` (+ Redeploy).
- Détails : `bot/README.md`.

## Broadcast (V20.7.4)

- Dans Paramètres → `dev app piece`, une fois le code saisi : bouton **get piece · +500** et bouton **BROADCAST · message à tous**.
- Le broadcast envoie un texte (≤ 1500 caractères) + une image optionnelle (redimensionnée côté app) au bot Railway (`AUTH_DIR/broadcasts.json`, 20 derniers).
- Route Vercel `/api/broadcast` : `GET` public (dernier message), `POST` protégé par le code admin (`BROADCAST_CODE`, par défaut le code dev).
- Côté utilisateurs : l’app vérifie le dernier broadcast à l’ouverture, toutes les 60 s et au retour au premier plan ; le message s’affiche en feuille (avec image) et, si les notifications sont autorisées, en notification système. App fermée sans autorisation : rien ne s’affiche tant que l’app n’est pas rouverte (vrai push = Web Push à ajouter plus tard).

## Fichiers

`index.html` (structure) · `style.css` (thème sombre/clair, RTL) · `app.js` (vérification, PWA, `APP_VERSION`) · `ui.js` (compte, onglets, BAN, réglages, dev app piece) · `ui-i18n.js` (traductions) · `sw.js` (cache hors ligne) · `manifest.webmanifest` · `api/check.js` + `src/worker.js` (service `/api/check`) · `api/send-code.js` · `api/verify-code.js` · `bot/` (bot Telegram/WhatsApp Railway, exclu du déploiement Vercel via `.vercelignore`).

## Mise à jour

- Chaque mise à jour change la version : `bash scripts/bump-dentsu-version.sh V20.x.y` (met à jour `app.js`, `ui.js`, `sw.js`, `index.html`).
- « Vérifier les mises à jour » compare `APP_VERSION` au `sw.js` en ligne et propose d’installer la nouvelle version.

Dev : NatsuTech’s / Alva’sDev 🇨🇬 — Dentsu Project
