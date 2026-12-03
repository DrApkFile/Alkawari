# Honest limits

What Alkawari does not do yet, or has not shown. Claim IDs point to [CLAIMS.md](CLAIMS.md), where each one lists its evidence and what it does not establish.

- **Testnet only.** Everything runs on Base Sepolia, Unichain Sepolia and Reactive Lasna. No rule has run on mainnet or with real money, and every wallet in the evidence is ours.
- **The engine is full.** The live engine serves 2 executors, the testnet maximum, so a third chain needs a second engine, which we have not deployed ([C17](CLAIMS.md)).
- **Schedules expire within 7 days on testnet.** The executor refuses a schedule rule that would run longer, so every recurring payment stops within a week and has to be created again ([C18](CLAIMS.md)).
- **Some refusals exist only in our verifier.** A recipient you did not give us (`RECIPIENT_NOT_FROM_USER`), another chain's contracts as a recipient, and a schedule that would never run (`SCHEDULE_NEVER_RUNS`) are refused by `verifyPlan` only. Someone who calls `createRule` directly gets past them. Every cap is still enforced on chain on every run. Details: [THREAT_MODEL.md](THREAT_MODEL.md).
- **An address you type is your responsibility.** The verifier only checks that it appears exactly in your sentence. The summary shows every recipient outside your address book in full with a `NEW ADDRESS` warning. It warns; it does not block.
- **The benchmark is small.** Benchmark B5 has 30 sentences, 5 of them in scope, and a model wrote them, not people. One in-scope item moves the success rate by 20 points ([C2](CLAIMS.md), [C3](CLAIMS.md)).
- **The Reactive leg of the benchmark was simulated.** Benchmark rules ran on local forks, with the callback proxy impersonated. The live runs in the README are separate and few ([C2](CLAIMS.md)).
- **The fuzzing campaign missed some refusals.** In the deep invariant run, refusal reasons 1, 6, 8, 9 and 10 were never reached (`RULE_NOT_FOUND`, `RUN_LIMIT`, `DAILY_CAP`, `INSUFFICIENT_ALLOWANCE`, `INSUFFICIENT_BALANCE`). Unit tests cover them, and `DAILY_CAP` also refused live ([C16](CLAIMS.md), [C9](CLAIMS.md)).
- **Latency comes from a handful of runs.** The measurements come from 4 triggers on one day, and the cross-chain figure is a single sample ([C11](CLAIMS.md)).
- **No audit.** The contracts have not been audited or formally verified. The mutation and invariant runs use our own tests and our own mutant list.
- **Not hosted yet.** The Vercel steps in [docs/DEPLOY.md](docs/DEPLOY.md) have not been tried. The app runs locally.
- **The Telegram notifier is self-run.** `packages/notifier` runs on your own machine with your own bot, and only while that machine is on. The server can't see it, so `/status` shows it as not observable. Delivery is at-least-once: a crash at the wrong moment can repeat one message. No notifier message has been delivered in a recorded run yet.
- **Hosted Telegram alerts trade privacy for convenience.** If you link a wallet with "Get alerts on Telegram", the bot service stores which Telegram chat belongs to that wallet until you send /stop. Anyone who reads that database (us, Cloudflare, or someone who breaks in) can tie the wallet to your Telegram account. The self-run notifier keeps nothing on our side. Details: [THREAT_MODEL.md](THREAT_MODEL.md).
- **Only ordinary wallets can link.** Linking checks a plain signature by ECDSA recovery, so smart-contract wallets (Safe and other ERC-1271 wallets) are not supported.
- **Alerts arrive within a cron interval, not instantly.** The hosted bot checks the chains once a minute and waits two confirmation blocks, so an alert comes about a minute or two after the event. It can come later if Cloudflare skips a run or Telegram asks it to wait. Delivery is at-least-once, so a rare duplicate is possible. No live delivery delay has been recorded yet.
- **The hosted bot is not deployed by us yet.** `docs/HOSTED-BOT.md` is the runbook. Until it runs, `/status` shows the hosted bot check as amber.
