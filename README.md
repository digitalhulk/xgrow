# XGrow

**Your own AI writer for X (Twitter), inside Telegram. Free to run, one file, no X API.**

Send it a rough thought or a photo. It sends back a ready-to-post draft, a photo idea and an **Open in X** button. You stay in control: nothing is posted until you press Post on X yourself.

![License: MIT](https://img.shields.io/badge/license-MIT-blue)
![Runs on Cloudflare Workers](https://img.shields.io/badge/runs%20on-Cloudflare%20Workers-f38020)
![Dependencies: 0](https://img.shields.io/badge/dependencies-0-brightgreen)

## What it can do

| You do | XGrow does |
|---|---|
| Send `/post` | Writes a fresh post on your niche |
| Type a rough thought | Turns it into a polished X post |
| Send a photo (caption optional) | Looks at the photo and writes a post from it |
| Tap **New draft** | Writes another one |
| Tap **Open in X** | Opens X with the text already filled in |
| Nothing at all | Sends you a draft every 2 hours during your active hours |

Every draft looks like this:

```text
Draft ready (lesson learned)

Post:
Google Ads run karne se pehle landing page check kiya karo.

Ad click ke baad agar website slow khulegi ya WhatsApp
button nahi milega, toh pura budget waste hoga.

Traffic laane se pehle rasta saaf rakhna zaroori hai.

Photo idea: A close-up of a phone showing a landing page next to a laptop
Characters: 218/280

[ Open in X ]  [ New draft ]
```

## How it works

```mermaid
flowchart LR
    A[You on Telegram] -->|text, photo, /post| B[Telegram Bot API]
    B -->|webhook + secret header| C[Cloudflare Worker<br>worker.js]
    T[Cron, every 2 hours] --> C
    C -->|prompt + photo| D[Google Gemini]
    D -->|post, photo idea, angle| C
    C -->|draft + buttons| A
    A -->|Open in X| E[X composer<br>you press Post]
```

1. Telegram delivers your message to the Worker. Requests without the right secret header get a `403`.
2. The Worker checks that the message is from **your** chat ID. Anyone else is refused before Gemini is called.
3. It builds a prompt from your `CONFIG` plus one of 10 rotating angles (tip, mistake, myth vs reality, behind the scenes...).
4. Gemini writes the post. If the main model is slow or down, a lighter model takes over, with one retry.
5. The Worker keeps the post within 280 characters and sends it back with the two buttons.

## What is in the package

| File | What it is |
|---|---|
| [`worker.js`](worker.js) | The entire bot. One file, zero imports |
| [`wrangler.toml`](wrangler.toml) | Worker name, cron schedule, logging |
| [`test.mjs`](test.mjs) | Offline tests with a mocked network, no keys needed |
| [`package.json`](package.json) | `npm test` and `npm run deploy` shortcuts |
| [`LICENSE`](LICENSE) | MIT: use it, change it, sell it |

## What you need

- A [Telegram](https://telegram.org) account
- A free [Cloudflare](https://dash.cloudflare.com/sign-up) account
- A free [Gemini API key](https://aistudio.google.com/apikey)
- [Node.js](https://nodejs.org) 20 or newer, to deploy from your computer

## Setup (about 10 minutes)

**1. Get the code**

```bash
git clone https://github.com/digitalhulk/xgrow.git
cd xgrow
npm test
```

**2. Make it yours.** Edit `CONFIG` at the top of `worker.js` (see [Customise](#customise)) and set your own `name` in `wrangler.toml`.

**3. Create the Telegram bot.** Open [@BotFather](https://t.me/BotFather), send `/newbot`, pick a name and username. Keep the token it gives you.

**4. Create the Gemini key** at [aistudio.google.com/apikey](https://aistudio.google.com/apikey).

**5. Deploy**

```bash
npx wrangler@4 login
npm run deploy
```

Wrangler prints your URL, like `https://<name>.<subdomain>.workers.dev`. Open it: you should see `XGrow bot is running`.

**6. Add three secrets**

```bash
npx wrangler@4 secret put TELEGRAM_BOT_TOKEN   # token from BotFather
npx wrangler@4 secret put GEMINI_API_KEY       # key from AI Studio
npx wrangler@4 secret put WEBHOOK_SECRET       # any long random string, only A-Z a-z 0-9 _ -
```

(Or add them in the Cloudflare dashboard: your Worker > Settings > Variables and Secrets.)

**7. Connect Telegram.** Open `https://<your-worker-url>/setup` once. You should see `"ok": true`.

**8. Lock the bot to you.** Send `/start` to your bot. It replies with your Chat ID. Save it as the fourth secret:

```bash
npx wrangler@4 secret put ALLOWED_CHAT_ID
```

**9. Done.** Send `/post`.

## Customise

Everything lives at the top of `worker.js`. Change it, then run `npm run deploy`.

| Setting | Meaning | Example |
|---|---|---|
| `pageName` | Your page or brand | `"My Bakery"` |
| `niche` | What you do | `"home bakery, custom cakes"` |
| `audience` | Who you write for | `"families in Pune"` |
| `language` | Post language | `"simple English"`, `"Hinglish"` |
| `tone` | How it should sound | `"warm, funny, short"` |
| `topics` | What to write about | `"orders, tips, behind the scenes"` |
| `topicsToAvoid` | What never to write about | `"politics, religion"` |
| `angles` | Post styles it rotates through | add or remove any |
| `ACTIVE_START_HOUR_IST` / `ACTIVE_END_HOUR_IST` | Hours for automatic drafts, India time. End hour is not included | `8` and `22`; `0` and `24` for 24/7 |
| `GEMINI_MODEL` / `GEMINI_FALLBACK_MODEL` | Which Gemini models to use | `"gemini-flash-latest"` |

The automatic schedule is `crons` in `wrangler.toml`. The default `30 */2 * * *` is UTC, which lands exactly on the hour in IST.

The bot's own replies (`/help`, errors) are in Hinglish. Search `worker.js` for `HELP` and `FAIL` to change them.

## Commands

| Command | Action |
|---|---|
| `/start` | Shows your Chat ID before setup, the welcome message after |
| `/help` | How to use the bot |
| `/post` | A new draft, now |

## Cost

Built to fit the free tiers of Telegram, Cloudflare Workers and the Gemini API. Check each provider's current limits for your usage.

## Security

- No token, key or chat ID is stored in the code. All four live in Cloudflare Secrets.
- The webhook verifies Telegram's `X-Telegram-Bot-Api-Secret-Token` header.
- Until `ALLOWED_CHAT_ID` is set, the bot only tells you your Chat ID and never calls Gemini. After that, only that chat can use it.
- The Gemini key is sent in a header, not in the URL, and secrets are masked in error logs.
- Your messages and photos are sent to Google's Gemini API to write the drafts. Do not send anything you would not share with it.

## Troubleshooting

| Problem | Fix |
|---|---|
| `/setup` says `"missing": [...]` | Add the secrets it names. In the dashboard, remember to press **Deploy** |
| Bot does not reply at all | Open `/setup` again and check for `"ok": true` |
| `kuch gadbad ho gayi, dobara /post try karo` | Gemini was slow, overloaded or rejected the call. Try again; the exact error is under your Worker > Observability |
| `Sorry, ye private bot hai.` | `ALLOWED_CHAT_ID` is not your Chat ID. Update the secret |
| No automatic drafts | Check the active hours in `worker.js` and the Cron Trigger in Cloudflare |

## Limits

- It does not post for you. That is deliberate, and it is why no X API is needed.
- It suggests a photo, it does not create images.
- It has no memory: each message is handled on its own.
- AI can add a detail you never said. **Read every draft before you post it.**

## License

[MIT](LICENSE)
