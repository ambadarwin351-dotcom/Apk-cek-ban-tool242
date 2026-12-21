# dentsu_cek — V20.0.0

PWA de vérification de numéros WhatsApp avec barre du bas **HOME / REWARDS / SETTING**.

- **HOME** : vérification du numéro (CHECK), Login local (nom + n° WhatsApp), tip.
- **REWARDS** : pièces 🪙, check-in quotidien 7 jours (D1..D7 : +20/+25/+30/+35/+45/+60/+100), vidéo bonus **+30** (1×/jour, `REWARD_VIDEO_URL`), pub sponsorisée **+250** (10×/jour, 8 s, `SPONSOR_AD_URL`).
- **SETTING** : mises à jour, support dev, BAN WHATSAPP 🩸 (500 pièces), langue (FR / EN / AR RTL / ES), mode clair, notifications, partage, contributeurs, aide, confidentialité, politique, infos, à propos.
- **BAN WHATSAPP** : 500 pièces → animation Premium → écran de succès + lien WhatsApp du dev.

## Fichiers

- `index.html` : coquille (pages, tabbar, overlays, sheets).
- `style.css` : thème sombre, thème clair (`body.light`), RTL, responsive PC/mobile.
- `app.js` : vérification, scan, PWA, mise à jour, intro skippable.
- `ui-i18n.js` : traductions fr / en / ar / es (`window.DENTSU_I18N`).
- `ui.js` : logique V20 (onglets, Rewards, Setting, Login, BAN, pub, vidéo, thème, langues).
- `sw.js` : cache `dentsu-cek-V20.0.0` (réseau d'abord).
- `manifest.webmanifest` : nom `dentsu_cek`.
- `api/check.js`, `src/worker.js` : service `/api/check`.

## Réglages utiles (`ui.js`)

| Constante | Rôle | Valeur |
| --- | --- | --- |
| `REWARD_VIDEO_URL` | vidéo bonus +30 | `https://files.catbox.moe/nr9siz.mp4` |
| `SPONSOR_AD_URL` | iframe/URL de la pub sponsorisée | `''` (vide → pub de démonstration) |
| `SPONSOR_VIEW_SECONDS` | compte à rebours avant réclamation | `8` |
| `BAN_PRICE` | coût de BAN WHATSAPP | `500` |

Dev : NatsuTech’s / Alva’sDev 🇨🇬
