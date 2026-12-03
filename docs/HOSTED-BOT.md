# Hosted Telegram bot: runbook

You run these steps yourself. Run every command from `packages/hosted-bot` unless a step
says otherwise. `npx wrangler` uses the wrangler version pinned in that package.

Design and limits: DECISIONS D49 (the platform figures and the cron interval) and D50 (the
design). What a leak exposes: THREAT_MODEL A12 and A13.

## Before you start

- This bot is a **second, separate bot**. A bot with a webhook can't answer `getUpdates`,
  which the self-run notifier uses, so keep your self-run bot as it is.
- The Worker watches the deployment named by `ALKAWARI_DEPLOYMENT` in `wrangler.toml`
  (deployment three by default). Until deployment three is in `contracts/addresses.json`,
  `/health` says it is waiting. To try the bot on deployment two first, set
  `ALKAWARI_DEPLOYMENT = "2"`, or deploy with `npx wrangler deploy --var ALKAWARI_DEPLOYMENT:2`, and deploy again without it once deployment three exists.

## One: Cloudflare account and login

Create a free account at `https://dash.cloudflare.com/sign-up`, then:

```sh
cd packages/hosted-bot
npx wrangler login
```

## Two: the D1 database and its schema

```sh
npx wrangler d1 create alkawari-hosted-bot
```

Copy the `database_id` it prints into `wrangler.toml`, replacing
`set-me-after-wrangler-d1-create`. Then apply the schema:

```sh
npx wrangler d1 execute alkawari-hosted-bot --remote --file schema.sql
```

## Three: the second bot in BotFather

In Telegram, open @BotFather, send `/newbot`, and pick a name and a username ending in
`bot`. Keep the token BotFather shows; you paste it in step four and never anywhere else.

In `wrangler.toml`, set:

- `BOT_USERNAME`: the bot's username without the `@`.
- `APP_ORIGIN`: the app's origin exactly as the browser shows it, for example
  `http://localhost:3000` locally or the Vercel URL once hosted. The link endpoints answer
  only this origin.

## Four: secrets

These commands keep the secrets out of your shell history and out of any file. Paste the
BotFather token at the prompt (nothing is shown as you type):

```sh
read -rs BOT_TOKEN
printf %s "$BOT_TOKEN" | npx wrangler secret put TELEGRAM_BOT_TOKEN
WEBHOOK_SECRET=$(openssl rand -hex 32)
printf %s "$WEBHOOK_SECRET" | npx wrangler secret put TELEGRAM_WEBHOOK_SECRET
openssl rand -hex 32 | npx wrangler secret put IP_HASH_SALT
```

Keep this terminal open: step six needs `$BOT_TOKEN` and `$WEBHOOK_SECRET`.

## Five: deploy

```sh
npx wrangler deploy
```

It prints the Worker URL, `https://alkawari-hosted-bot.<your-subdomain>.workers.dev`. Keep
it in a variable:

```sh
WORKER_URL=https://alkawari-hosted-bot.<your-subdomain>.workers.dev
curl -sS "$WORKER_URL/health"
```

`/health` shows `lastRunAt: null` until the first cron run. Cloudflare says a new cron
trigger can take some minutes to start running.

## Six: register the webhook with its secret token

```sh
curl -sS "https://api.telegram.org/bot$BOT_TOKEN/setWebhook" \
  --data-urlencode "url=$WORKER_URL/telegram" \
  --data-urlencode "secret_token=$WEBHOOK_SECRET" \
  --data-urlencode 'allowed_updates=["message"]' \
  --data-urlencode "drop_pending_updates=true"
curl -sS "https://api.telegram.org/bot$BOT_TOKEN/getWebhookInfo"
```

The first call answers `"ok":true`. The second shows the URL and no `last_error_message`.
Any request to `/telegram` without the secret header is refused as unauthorized.

Then clear the secrets from the shell: `unset BOT_TOKEN WEBHOOK_SECRET`.

## Seven: point the app at the Worker

In `app/.env.local`, add the line below, then restart or rebuild the app:

```sh
HOSTED_BOT_URL=https://alkawari-hosted-bot.<your-subdomain>.workers.dev
```

The "Get alerts on Telegram" panel appears on the home page and on each rule page. `/status`
gains a "Hosted Telegram bot" check. It turns green once a cron run has finished cleanly
within the last few minutes and the chains are caught up.

## Eight: live proof of delivery delay

1. Note the time first: `date -u +%Y-%m-%dT%H:%M:%SZ`.
2. In the app, connect your wallet, tap **Get alerts on Telegram**, sign the message, and
   press **Start** in the bot. It replies "Linked to" your short wallet address and "Send /stop to unlink." The app
   shows "Linked".
3. Send one payment that one of your rules on the watched deployment reacts to (for example
   a payment to your wallet for a notify or send rule, or an approval for an approval
   alert).
4. Wait for the Telegram message, then run from the repository root:

```sh
npx tsx scripts/hosted-bot-proof.ts --since=<the time from step one> --health=$WORKER_URL
```

The script reads the sent log from D1 with wrangler and re-reads each transaction and its
block time from the chain. It writes `evidence/hosted-bot-delivery-<time>.json` with each
delivery's measured delay (send time minus block time) and a summary. A run with no
matching delivery is still written, marked `ok: false`. Commit the file whatever it says.

## Unlink and remove

- A user sends `/stop` to the bot to delete their link at once.
- To remove everything: `npx wrangler delete`, then
  `npx wrangler d1 delete alkawari-hosted-bot`, then send `/deletebot` in BotFather.
- If the bot token leaks: in BotFather send `/revoke` and get a new token, put it with
  `wrangler secret put TELEGRAM_BOT_TOKEN`, and run step six again.
