# Abou Al-Meta — Cek Ban WhatsApp

Application mobile (PWA) installable sur Android, thème rouge/bleu, **interface en français** :
titre **Abou Al-Meta**, menu ⋮, champ indicatif + numéro, bouton **CHECK**, écran de scan puis fiche de la cible.

## Utilisation

1. Ouvre la page publiée (Freecode Publish).
2. Sur Chrome Android : menu ⋮ → **Ajouter à l'écran d'accueil** (ou bouton *Installer l'application* dans le menu de l'app).
3. Saisis l'indicatif (242 par défaut) et le numéro, puis appuie sur **CHECK**.
4. L'écran de scan (radar + journal + barre de progression) tourne ~4 s puis affiche :
   - le numéro cible formaté, le pays (drapeau + nom),
   - le statut : `BANNI / NON ENREGISTRÉ`, `ACTIF SUR WHATSAPP` ou `VÉRIFICATION IMPOSSIBLE`,
   - un badge **EN DIRECT** (service joignable) ou **ÉCHEC** (service injoignable),
   - boutons : ouvrir dans WhatsApp, copier le numéro, nouvelle vérification.

## Fonctionnement de la vérification

L'app appelle son propre service : `GET /api/check?number=<chiffres>` (voir `../src/worker.js`).

Ce service lit la page officielle `https://wa.me/<numéro>` avec un **agent mobile Android**.
C'est la seule condition pour que WhatsApp renvoie le marqueur `wame_code=...` :

| Ce que contient la page | Conclusion |
| --- | --- |
| marqueur `wame_code=...` présent | numéro **enregistré** → `ACTIF SUR WHATSAPP` |
| `og:title` différent de « Share on WhatsApp » (compte business) | numéro **enregistré** → `ACTIF SUR WHATSAPP` |
| `Chat on WhatsApp with ...` sans marqueur | numéro **non enregistré** → `BANNI / NON ENREGISTRÉ` |
| page illisible / erreur réseau | `ÉCHEC` (aucun résultat inventé) |

Avec un agent *desktop* ou via un relais public, WhatsApp n'envoie jamais `wame_code` :
tous les numéros semblent alors « non enregistrés ». C'est pour cela que les relais CORS
publics ont été abandonnés au profit de ce service dédié.

**Limites** : WhatsApp ne publie aucune API officielle donnant l'état « banni ».
Un numéro banni et un numéro jamais inscrit sont indiscernables via `wa.me` : les deux
ressortent « non enregistrés ». Un numéro enregistré dont le téléphone est simplement
éteint / hors ligne ressort `ACTIF` (wa.me teste l'existence du compte, pas la présence en ligne).

## API dédiée (optionnelle)

Dans `app.js`, `CHECK_API` permet de pointer vers un endpoint externe appelé
`CHECK_API + <indicatif><numéro>` et renvoyant `{ "registered": true|false }` (ou
`banned`, `exists`, `active`, `status`).

## Structure

```
cek-ban-app/            application statique (racine du dépôt GitHub / Vercel)
  index.html            interface (resultat, support, signature)
  style.css             thème rouge/bleu
  app.js                logique (saisie, scan, appel /api/check, maj auto, PWA)
  manifest.webmanifest  manifeste PWA
  sw.js                 cache hors-ligne, réseau d'abord, /api jamais mis en cache
  img/hero.jpg          illustration
  icons/                icônes 192 / 512
api/check.js            fonction Vercel : /api/check?number=... (lit wa.me, UA Android)
src/worker.js           même service au format Worker (aperçu Freecode / Cloudflare)
wrangler.jsonc          configuration Worker (assets = ./cek-ban-app)
```

## Déploiement Vercel

Le dépôt GitHub est déployé sur Vercel : `https://apk-cek-ban.vercel.app/` (projet `apk-cek-ban`).
Vercel sert `cek-ban-app/` à la racine et exécute `api/check.js` sur `/api/check`.
Un `git push` sur `main` redéploie automatiquement le site.

## Mise à jour automatique

`sw.js` va chercher chaque fichier sur le réseau d'abord (cache seulement hors ligne) et
`app.js` vérifie `sw.js` à chaque lancement, toutes les 30 min et au retour au premier plan.
Dès qu'une nouvelle version est en ligne, le service worker se met à jour et l'app se recharge.

## Version

`V19.0.9986` — Dev : Natsu Tech (affiché en bas de l'écran d'accueil et dans Support).

À chaque nouvelle version, changer la version à 3 endroits (ils doivent être identiques) :
`APP_VERSION` dans `app.js`, le nom du cache `abu-meta-<VERSION>` dans `sw.js`, et le texte
`V…` dans `index.html` (signature + Support) et ce README. Le bouton **MISE À JOUR** compare
`APP_VERSION` à la version lue en ligne dans `sw.js` : s'il y a une différence, il propose
d'installer la nouvelle version.

## Boutons

- **Download app** (menu ⋮, en premier) : ouvre directement la fenêtre d'installation native de
  Chrome (« Installer / Annuler »). L'événement `beforeinstallprompt` est capturé très tôt dans
  le `<head>` de `index.html` (`window.__installPrompt`) puis déclenché au clic. Si Chrome ne
  propose pas l'installation (app déjà installée, navigateur intégré WhatsApp/Facebook, Firefox,
  ou invite déjà refusée récemment), un simple message l'indique.
- **MISE À JOUR** (haut, gauche) : vérifie en ligne si une version plus récente existe et
  propose de l'installer (vide le cache, met à jour le service worker, recharge).
- **DEV SUPPORT** (haut, milieu) : ouvre WhatsApp sur le `242053323191`.
- **BAN WHATSAPP 🩸** (haut, droite) : animation Premium (couronne, chargement), affiche
  « Pls Contact Dev Natsu » pendant 2 s puis l'écran disparaît.
- **Bouton flottant WhatsApp** (en bas à droite) : ouvre la chaîne
  `https://whatsapp.com/channel/0029VbCIxciCsU9YqWtYas0g`.
- **CHECK** : placé juste sous l'image, au lieu du bas de l'écran.

## Écran de lancement

Au démarrage, l'app affiche une intro « WELCOME... » façon horreur (glitch, yeux rouges,
scanlines, vibration) pendant ~4,5 s : WELCOME... → TU N'AURAIS PAS DÛ OUVRIR ÇA →
ABOU AL-META TE VOIT → ANALYSE DU SYSTÈME... → ENTRE TON NUMÉRO.
Un toucher sur l'écran (ou une touche) passe l'intro. Avec « réduire les animations »
activé sur le téléphone, les animations CSS sont désactivées mais la séquence reste.

## Icône

Les icônes `icons/icon-192-v19.png` et `icons/icon-512-v19.png` sont générées depuis
l'illustration « APK CHECK BAN WhatsApp » (recadrage carré centré).

Important : Android garde l'icône de l'app installée tant que l'URL de l'icône dans
`manifest.webmanifest` ne change pas. À chaque nouvelle icône, il faut donc **changer le nom
du fichier** (ex. `icon-192-v20.png`) dans `manifest.webmanifest`, `index.html`
(`rel="icon"`, `apple-touch-icon`) et `sw.js` (ASSETS). Les anciens fichiers peuvent rester.

## Notes

- L'app est une PWA : elle s'installe sur Android sans APK.
- Seul le numéro saisi est envoyé au service ; rien n'est stocké.
