# XGrow

Telegram bot that drafts X posts for BYAL with Gemini, running on one Cloudflare Worker (`summii`). It never posts by itself: each draft comes with an "Open in X" button.

## Files
- `worker.js` - the whole bot. Edit `CONFIG` at the top for niche, language, tone and hours.
- `test.mjs` - offline self-check: `node test.mjs`
- `wrangler.toml` - worker name and cron (every 2 hours, on the IST hour)

## Setup
1. Create a bot with @BotFather and a key at https://aistudio.google.com/apikey
2. `npx wrangler@4 login`, then `npx wrangler@4 deploy`
3. Add Worker secrets (never in the repo): `TELEGRAM_BOT_TOKEN`, `GEMINI_API_KEY`, `WEBHOOK_SECRET` (`A-Za-z0-9_-`)
4. Open `https://<worker-url>/setup` and check for `"ok": true`
5. Send `/start` to the bot, add the Chat ID it replies with as the secret `ALLOWED_CHAT_ID`

## Commands
`/post` new draft, `/help` help, any text = polish it into a post, any photo = post from the photo.
