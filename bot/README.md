# dentsu_cek — bot Telegram + WhatsApp (Railway)

Ce dossier contient le bot qui envoie les **codes de vérification à 6 chiffres** de l’application
dentsu_cek. Il tourne sur **Railway** (dossier racine du service : `bot`) et il est piloté depuis
**Telegram** par le développeur.

- Un **seul numéro WhatsApp** est jumelé à la fois (Baileys 2026, alias `@whiskeysockets/baileys`).
- Le numéro sert uniquement à envoyer les codes demandés par l’app (un message par demande,
  délai mini entre deux envois, plafond horaire, vérification que le destinataire a WhatsApp).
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

Puis **Redeploy** le projet Vercel.

## 4. Utiliser le bot sur Telegram

- `/reqpair 242065141056` → jumelle ce numéro WhatsApp. Si un autre numéro est déjà connecté,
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
  → `{ ok: true, expiresIn: 300 }`
  ou `{ ok: false, error }` avec `error` parmi :
  `bad_phone`, `rate_limited` (+ `retryAfter`), `not_on_whatsapp`, `wa_offline`, `send_failed`, `busy`.
- `POST /code/verify` `{ "phone": "242065141056", "code": "123456" }`
  → `{ ok: true }`
  ou `{ ok: false, error }` avec `error` parmi :
  `bad_phone`, `bad_code_format`, `no_code`, `expired`, `bad_code` (+ `attemptsLeft`), `too_many_attempts`.
- `GET /health` → état du bot et de la session WhatsApp (aucun secret).

## Messages WhatsApp envoyés

Un message avec le code en gras et un bouton **« 📋 Copie »** (si WhatsApp le refuse,
le même texte est envoyé en message simple : le code reste copiable par appui long).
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
