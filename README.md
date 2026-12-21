# dentsu_cek — V20.2.1

PWA de vérification de numéros WhatsApp avec barre du bas **HOME / REWARDS / SETTING**.

- **HOME** : vérification du numéro (CHECK), Login local (nom + n° WhatsApp), tip. Le bouton Login n'apparaît en haut à droite que sur **Setting**.
- **REWARDS** : pièces 🪙, check-in quotidien 7 jours (D1..D7 : +20/+25/+30/+35/+45/+60/+100), vidéo bonus **+100** (3×/jour, `REWARD_VIDEO_URL`, récompense à la fin de la lecture), 3 étapes illustrées (toucher pour zoomer).
- **SETTING** : liste native groupée — Mise à jour, Support développeur, BAN WHATSAPP 🩸 (500 pièces), Langue (FR / EN / AR RTL / ES), Mode clair, Notifications, Partage, Contributeurs, Rejoindre le Dev, Aide, Confidentialité, Politique, Vérifier les mises à jour, Version, Infos, À propos, Support.
- **BAN WHATSAPP** : 500 pièces → animation Premium → écran de succès + lien WhatsApp du dev.

## Fichiers

- `index.html` : coquille (pages, tabbar, overlays, sheets).
- `style.css` : thème sombre, thème clair (`body.light`), RTL, responsive PC/mobile, liste Setting native.
- `app.js` : vérification (`/api/check`, repli sur le domaine officiel), scan, PWA, mise à jour, intro skippable, `APP_VERSION`.
- `ui-i18n.js` : traductions fr / en / ar / es (`window.DENTSU_I18N`).
- `ui.js` : logique (onglets, Rewards, Setting, Login, BAN, vidéo bonus, thème, langues).
- `sw.js` : cache `dentsu-cek-V20.2.1` (réseau d'abord).
- `manifest.webmanifest` : nom `dentsu_cek`.
- `api/check.js`, `src/worker.js` : service `/api/check`.

## Mise à jour de l'app

- **Chaque mise à jour change la version** : `APP_VERSION` dans `app.js` (et `ui.js`), `CACHE` dans `sw.js` (format `dentsu-cek-V…`).
- « Vérifier les mises à jour » compare `APP_VERSION` au `sw.js` en ligne ; si une version plus récente existe, l'app propose de l'installer (vide caches + recharge).
- La version affichée (Home, Setting, feuilles) vient de `[data-ver]`, rempli par le JS : rien à modifier dans `index.html` à la main.

| Constante (`ui.js` / `app.js`) | Rôle | Valeur |
| --- | --- | --- |
| `REWARD_VIDEO_URL` | vidéo bonus +100 | `https://files.catbox.moe/nr9siz.mp4` |
| `VIDEO_REWARD` | pièces par vidéo | `100` |
| `VIDEO_DAILY_MAX` | vidéos bonus par jour | `3` |
| `BAN_PRICE` | coût de BAN WHATSAPP | `500` |
| `VERCEL_HOST` | domaine officiel | `dentsu-cek-ban.vercel.app` |

Dev : NatsuTech’s / Alva’sDev 🇨🇬
