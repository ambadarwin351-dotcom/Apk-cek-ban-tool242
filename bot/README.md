# dentsu_cek — bot Telegram + WhatsApp (Railway)

Ce dossier contient le bot qui envoie les **codes de vérification à 6 chiffres** de l’application
dentsu_cek. Il tourne sur **Railway** (dossier racine du service : `bot`) et il est piloté depuis
**Telegram** par le développeur.

- Les **codes de vérification partent par Telegram** (bot `@dentsu_project_bot`) : pas de jumelage
  WhatsApp nécessaire pour qu’un utilisateur reçoive son code.
  - Numéro pas encore lié à une discussion → l’app reçoit un **lien « Démarrer »** à usage unique
    (`https://t.me/dentsu_project_bot?start=<jeton>`, valable 10 min, affiché comme bouton, jamais en texte).
  - L’utilisateur appuie sur **Démarrer** → le bot envoie le code à 6 chiffres dans la discussion
    et mémorise le lien numéro → discussion (`AUTH_DIR/tg-links.json`). Les demandes suivantes
    partent directement dans la même discussion.
- Un **numéro WhatsApp** peut toujours être jumelé (Baileys 2026, alias `@whiskeysockets/baileys`)
  via `/reqpair`, mais il n’est **plus utilisé** pour envoyer les codes.
- Les codes sont créés et stockés **côté serveur** (mémoire du bot) : valables **5 minutes**,
  **3 essais maximum**, **1 demande par minute et par numéro**.

## 1. Créer le bot Telegram

1. Dans Telegram, écris à **@BotFather** → `/newbot` → note le **jeton** (ne le partage avec personne).
2. Écris à **@userinfobot** pour connaître ton **identifiant Telegram** (un nombre).

## 2. Déployer sur Railway

1. Sur [railway.app](https://railway.app) : **New Project → Deploy from GitHub repo** →
   choisis `ambadarwin351-dotcom/dentsu-cek`.
2. Dans le service créé → **Settings → Source → Root Directory** : mets **`bot`**
   (Railway lit alors `bot/package.json` et `bot/railway.json`).
3. **Settings → Volumes** : ajoute un volume monté sur **`/app/auth`**
   (pour garder la session WhatsApp après un redémarrage).
4. **Variables** (onglet Variables) :

   | Variable | Valeur |
   | --- | --- |
   | `TELEGRAM_BOT_TOKEN` | jeton donné par BotFather |
   | `ADMIN_TELEGRAM_ID` | ton identifiant Telegram (nombre) |
   | `BOT_SHARED_SECRET` | une longue chaîne aléatoire (`openssl rand -hex 32`) |
   | `AUTH_DIR` | `/app/auth` (chemin du volume) |

5. **Settings → Networking → Generate Domain** : Railway te donne une URL publique
   `https://xxxx.up.railway.app`. Ouvre-la : tu dois voir `{"ok":true,...,"service":"dentsu-cek-bot"}`.

> Le bot n’a pas besoin de `PORT` : Railway le fournit automatiquement.

## 3. Relier l’app (Vercel) au bot

Dans Vercel → projet **dentsu-cek** → **Settings → Environment Variables** (Production) :

| Variable | Valeur |
| --- | --- |
| `BOT_URL` | l’URL Railway, sans `/` final (ex. `https://xxxx.up.railway.app`) |
| `BOT_SHARED_SECRET` | **exactement** le même secret que sur Railway |
| `BROADCAST_CODE` | facultatif : code admin exigé par `POST /api/broadcast` (par défaut le code « dev app piece ») |

Puis **Redeploy** le projet Vercel.

## 4. Utiliser le bot sur Telegram

**Côté utilisateurs (aucune commande à taper) :**
1. Dans l’app, l’utilisateur saisit son nom et son numéro, puis appuie sur « Recevoir le code ».
2. L’app appelle `/api/send-code`. Si le numéro n’a jamais été lié, elle affiche un **bouton bleu
   « Ouvrir Telegram et recevoir le code »** (le lien `t.me/...?start=...` n’est pas affiché).
3. L’utilisateur appuie sur le bouton → Telegram s’ouvre sur `@dentsu_project_bot` → il appuie sur
   **Démarrer** → le code à 6 chiffres arrive dans la discussion.
4. Il revient dans l’app, saisit le code → compte vérifié. Les prochaines demandes arrivent
   directement dans la même discussion Telegram.

**Côté admin (toi) :**
- `/reqpair 242065141056` → jumelle ce numéro WhatsApp (optionnel, plus utilisé pour les codes). Si un autre numéro est déjà connecté,
  il est **remplacé** (ancienne session fermée et effacée).
  Le bot répond avec un **code de jumelage** (ex. `ABCD-1234`) : sur le téléphone du numéro,
  ouvre WhatsApp → **Appareils liés → Lier un appareil → Lier avec le numéro de téléphone**,
  puis saisis ce code (valable ~1 minute).
- Une fois lié, le bot annonce « ✅ WhatsApp connecté : +242… ». Les codes partent alors
  depuis ce numéro quand un utilisateur appuie sur « Recevoir le code » dans l’app.
- `/status` → numéro connecté, codes en attente, durée de vie du bot.
- `/cancel` → annule un jumelage en cours. `/logout` → déconnecte le numéro.

## Routes HTTP du bot (appelées seulement par Vercel)

Toutes exigent l’en-tête `x-bot-secret: <BOT_SHARED_SECRET>`.

- `POST /code/send` `{ "phone": "242065141056" }`
  → numéro déjà lié : `{ ok: true, via: "telegram", expiresIn: 300 }` (code envoyé dans la discussion)
  → numéro pas encore lié : `{ ok: true, via: "telegram", needStart: true, tgUrl: "https://t.me/dentsu_project_bot?start=<jeton>", expiresIn: 300 }`
  ou `{ ok: false, error }` avec `error` parmi :
  `bad_phone`, `rate_limited` (+ `retryAfter`), `telegram_unavailable`, `tg_send_failed`.
- `POST /code/verify` `{ "phone": "242065141056", "code": "123456" }`
  → `{ ok: true }`
  ou `{ ok: false, error }` avec `error` parmi :
  `bad_phone`, `bad_code_format`, `no_code`, `expired`, `bad_code` (+ `attemptsLeft`), `too_many_attempts`.
- `POST /broadcast` `{ "text": "…", "image": "data:image/jpeg;base64,…"? }`
  → `{ ok: true, item: { id, text, image, at } }` ; texte ≤ 1500 caractères, image optionnelle
  (png/jpeg/webp/gif, ≤ 2 600 000 caractères). Les 20 derniers messages sont gardés dans
  `AUTH_DIR/broadcasts.json` (volume Railway, préservé par `wipeAuth`).
  Erreurs : `bad_json`, `bad_text`, `text_too_long`, `bad_image`, `image_too_large`.
- `GET /broadcast/latest` → `{ ok: true, item: { id, text, image, at } | null }`
  (dernier message envoyé depuis l’app ; c’est `/api/broadcast` côté Vercel qui l’expose).
- `GET /health` → état du bot (`botUsername`, `telegramLinked`, `pendingCodes`, `broadcasts`) et de la session WhatsApp (aucun secret).

`/api/send-code` côté Vercel relaie uniquement `ok`, `expiresIn`, `via`, `needStart`, `tgUrl`
(validé `https://t.me/<bot>?start=<jeton>`) et `error`/`retryAfter`.

`/api/broadcast` côté Vercel : `GET` public → dernier message (ou `item: null`) ; `POST`
`{ code, text, image? }` réservé au développeur (code comparé à `BROADCAST_CODE`, 403 `bad_code`
sinon). L’app interroge `GET /api/broadcast` à l’ouverture puis toutes les 60 s et affiche le
message tant que l’utilisateur ne l’a pas vu ; si les notifications sont activées, une
notification système est aussi envoyée. Sans autorisation de notification, le message apparaît
à l’ouverture de l’app (pas de push en arrière-plan app fermée).

## Message Telegram envoyé

Un message avec le code en police monospace (un appui dessus le copie) et un bouton natif
**« 📋 Copier le code »** (`copy_text`, Bot API 7.11+) : l’utilisateur colle ensuite le code dans
l’application avec le bouton **« Coller »** à côté du champ (ou par appui long → Coller).
Valable 5 minutes. Le bot peut aussi être configuré via `TELEGRAM_BOT_USERNAME`
(défaut `dentsu_project_bot`, repli si `getMe` échoue).
Le message est aussi copiable dans l’app (bouton « Copier » à côté du code pendant la saisie).

```
🔐 dentsu_cek — vérification

Ton code : 123456

⏱ Valable 5 minutes.
🔒 Ne le partage avec personne.
```

## Limites et bon à savoir

- Les codes sont en **mémoire** : un redémarrage du bot les efface (l’utilisateur redemande un code).
- La session WhatsApp est dans `AUTH_DIR` : sans volume Railway, il faut refaire `/reqpair` après chaque redéploiement.
- Anti-bannissement : envoi uniquement à la demande, un message par demande, délai mini de 1,8 s
  entre deux envois, plafond de 20 envois/heure, contrôle `onWhatsApp` avant envoi, aucune lecture
  ni réponse aux messages entrants, `markOnlineOnConnect: false`, historique non synchronisé.
- `baileys-2026@1.3.0` n’est plus publié sur npm public : `package.json` l’installe depuis
  l’archive GitHub `alva-natsu242/baileys-2026` épinglée au commit de la 1.3.0
  (`63c85f1b420f0286c530196a19b6aa1d38cabb00`), sous le nom `@whiskeysockets/baileys`.

## Tests locaux

```bash
cd bot
npm install
npm test                      # règles : 5 min, 3 essais, 1/min/numéro
PORT=8080 BOT_SHARED_SECRET=test node index.js   # puis curl http://127.0.0.1:8080/health
```
