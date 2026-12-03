# Alkawari notifier (self-run)

A small local process that tells you on Telegram when your Alkawari rules on the
**current deployment** do something. You run it on your own machine, with your own bot.
It holds no private key and only reads the chain. Alkawari's server never sees it, and
`/status` says so.

## What it sends

For rules owned by `WATCH_OWNER` on Base Sepolia and Unichain Sepolia, it reports:

- `Watched`: an NFT left your wallet, or you approved a spender.
- `Alert`: a notify rule saw a payment.
- `RuleExecuted`: the amount in token units and the recipient.
- `RuleRefused`: the reason by name, for example `DAILY_CAP (the per-day limit is reached)`.
- The callback proxy's `CallbackFailure`, for `onTrigger` and `onWatch` payloads.

Messages are plain text built by code, with no model text and no formatting mode. The
only links in them go to `sepolia.basescan.org` or `sepolia.uniscan.xyz`. **A message
from your bot that asks you to open any other link did not come from this notifier.**
If you get one, your bot token has leaked: revoke it in @BotFather.

## Setup

1. Create a bot with @BotFather and copy its token.
2. Copy `.env.example` to `packages/notifier/.env` and fill in `TELEGRAM_BOT_TOKEN` and
   `WATCH_OWNER` (your wallet address). The RPC URLs are optional. `.env` is git-ignored.
3. Link your chat: `npm run notifier:link`. It prints a one-time code. Send that code to
   your bot within five minutes. Only the chat that sends the code is linked. The
   chat ID is saved in `packages/notifier/.notifier/link.json`.
4. Run it: `npm run notifier`. The first run starts at the latest block, so you get no
   history. To replay from a block, run `npm run notifier -- --from-block=84532:<block>`.

## No repeats, and what a crash can do

The cursor and the keys of sent events (`chain:tx:logIndex`) are saved in
`.notifier/state-deployment-<n>.json`. The file is written by rename, so a crash never
leaves it half-written.

After a restart, an event already sent is never sent again. The one exception is a crash
between Telegram accepting a message and the state write. That message is sent once more.
This is at-least-once delivery, chosen on purpose: losing a security alert is worse than
seeing a rare duplicate.

If Telegram refuses or rate-limits a message, the cursor stays before it and the next
pass retries it.

The bot token comes only from the environment and is never written to a file or a log.
Errors replace it with `<bot token>`.

## Not built

- This process runs only while your machine is on. For alerts with your machine off, the
  hosted bot (`packages/hosted-bot`, runbook in `docs/HOSTED-BOT.md`) is a separate
  option. It stores your wallet ↔ chat link on our side; this notifier stores nothing there.
- Only the current deployment is watched. Older deployments are not.
