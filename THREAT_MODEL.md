# THREAT_MODEL (draft, 2026-11-26)

| # | Adversary | Capability | Defence | Where |
|---|---|---|---|---|
| A1 | Prompt attacker (the user's own text, or text pasted from elsewhere) | Makes the model propose a bad plan | Deterministic verifier V1–V10; recipient must be verbatim in user text or self/book; code-rendered summary; on-chain caps | `packages/core/src/verify`, executor |
| A2 | Model error / hallucination | Wrong token, amount, address, loop | Same as A1; `MODEL_OUTPUT_INVALID` on any schema failure, no repair | core |
| A3 | Anyone calling `onTrigger` | Fake callbacks | `onlyServiceProvider` + `onlyCallbackSender` | executor |
| A4 | Anyone calling `react` | Fake logs | `onlySystem` | engine |
| A5 | Replay / duplicate delivery | Double payment | `usedTriggerKey[ruleId][key]` | executor |
| A6 | Malicious RuleCreated from a non-Alkawari contract | Make the engine subscribe to junk | Engine accepts rule events only from its owner-set executor list | engine |
| A7 | Our server compromised | Change plans shown to users | User still sees and signs the on-chain `createRule` params in the wallet; executor maxima cap damage; server is not on the execution path | app, executor |
| A8 | Griefing the engine (many rules) | Exhaust gas / REACT | `MAX_RULES_PER_SUBSCRIPTION`, `MAX_SCHEDULE_RULES`, `CapacityReached` | both |
| A9 | Engine owner (or whoever holds its key) | `withdraw` the engine's whole lREACT balance (D14), which pays reaction fees, so rules stop firing until it is refunded | Can't move user funds: those stay in the user's wallet on the executor's chain, under the user's own approval to the executor and the executor's per-rule caps; the engine holds none | engine |
| A10 | Anyone on the internet, through `/break` | Burn the shared Groq free-tier quota so the planner stops for everyone (benchmark runs included) | Per-IP limit (2/min, 10/UTC day), 3/min across IPs, daily cap of 40 attempts; at the cap the model is not called and the page shows recorded results, never a scripted answer (D41). Counters are in process memory: per instance on serverless, reset on restart; Groq's own quota is the hard stop. A user behind a shared IP shares its limit | app |
| A11 | A hostile or spammy watched contract (contracts only, D48; not deployed) | An NFT contract the owner chose emits fake `Transfer(from = owner)` logs, or someone gets the owner to sign many approvals, so the engine pays a reaction and a callback per log | Watch rules can only notify: `AlertOnlyTrigger` at create, and neither `onWatch` nor a watch rule reaching `onTrigger` can reach a transfer (invariant `watchRulesNeverMoveTokens`). Subscriptions filter on the owner in topic1, so other wallets' activity never arrives. At most 4 live watches per owner per executor. ERC-165 at create only proves the contract *said* it was ERC-721 then. Cost bounded only by the rule's `maxRuns`, expiry and the owner's cancel (see Not defended against) | both |
| A12 | Whoever gets the hosted bot's token or a Worker secret (D50) | **Bot token:** sends messages as the bot to every linked chat (phishing such as "click to revoke", from a name users trust), and can set a new webhook, which silently cuts our Worker off. **Webhook secret:** forges Telegram updates, which by itself only lets them press /start or /stop for a chat ID they name; a code still needs the wallet's signature, so they cannot link a wallet they don't control, but they can unlink any chat whose ID they know. **IP salt:** turns stored rate-limit hashes back into IPs by brute force over the address space, for at most one window. **Cloudflare account / D1:** the whole wallet ↔ chat table | Secrets only in `wrangler secret`, never logged (observability off) or committed; the token pattern is in the gate's secret scan. Alerts link only to the two block explorers (README, `/help` reply). Response: BotFather `/revoke`, new token, `wrangler secret put`, `setWebhook` again; rotate the webhook secret the same way. Nothing on chain changes: the bot holds no key | hosted bot |
| A13 | Anyone who reads the hosted bot's database (us, Cloudflare, an attacker with the account) | Learns which Telegram chat belongs to which wallet, so a pseudonymous wallet gets tied to a Telegram identity, and sees when alerts were sent | We store only the link, link codes until a day after expiry, the 30-day sent log (no chat ID, no message text), cursors, public rule data and salted IP hashes. `/health` gives counts only; no endpoint answers "is this wallet linked". `/stop` deletes the link at once. The trade-off is stated in LIMITS.md, and the self-run notifier stays as the option that keeps nothing on our side | hosted bot |

## Found and handled
- **`_unregister` sent every non-received ref to the schedule list (D48).** Harmless with two trigger kinds; with watch kinds it would have removed a schedule instead of the watch ref. Fixed before any watch kind existed on chain; regression test W01 and mutant W01.
- **Cap carry-over when a rule is changed (D40).** Changing a rule cancels it and creates a new one, and the new rule's daily count starts at 0. Mid-day, that lets more leave today than the old daily cap: with 2 USDC already sent under a 2/day rule, a new 3/day rule could send 3 more (5 in total). Each executor cap is still enforced per rule; the gap is between rules. Handled in the app: before any signature, today's spend (`spentInDay` for the current UTC `dayIndex`) is read from the chain, the total is stated in plain words, and "Start tomorrow (UTC)" cancels now and creates the new rule only after 00:00 UTC by chain time (a client-side prompt, no server). Not enforced on chain: a user who chooses "Change now anyway", or who calls `cancelRule` and `createRule` directly, gets both days' worth. Tests B02 (UTC midnight edges), B07, B10.
- **Between cancel and create, no rule runs (D40).** Triggers in that gap are not handled by either rule. The page states this before signing, pre-flights every step in order with `eth_simulateV1`, and shows "Old rule cancelled, new rule not created." whenever the second step does not confirm.
- **Change requests carry the current rule's recipient (D40).** The verifier counts the current rule's 0x recipient as user text. The browser supplies it, so it is no stronger than the sentence, which can already contain any address. A different address is still `RECIPIENT_NOT_FROM_USER`.

## Guarded by the verifier only (no on-chain backstop)
Three refusals exist only in `verifyPlan`. `createRule` accepts all three, so a
direct `createRule` call (our app bypassed, or a wallet talking to the executor
itself) gets past them:
- `RECIPIENT_NOT_FROM_USER`: a recipient that is not the user, not in the user's
  address book, and not an address the user typed. The chain accepts any recipient
  except zero, the executor itself and its token (D16).
- `RECIPIENT_INVALID` for the *other* chain's executor, the engine, the callback
  proxies or the other chain's USDC: each executor checks only its own address and
  its own token (D17).
- `SCHEDULE_NEVER_RUNS`: a schedule whose first run falls at or after its expiry.
  The chain stores it and it never runs (D17).
The executor still enforces every cap on every run of such a rule: per-run, per-day,
expiry, max runs, pause and cancel, the fixed recipient, and the owner's own
allowance. Whoever calls `createRule` directly signs it from their own wallet, so
these refusals protect the user from the model, not from themselves.

## Not defended against
- A user who creates a rule sending to an attacker's address they typed or pasted themselves. A typed address is the user's responsibility: the verifier only checks that it appears verbatim in their text. The code-rendered summary makes that visible: every recipient not in the address book (and not the user's own wallet) is shown in full with a `NEW ADDRESS` warning to check every character before approving (D33). This is a warning, not a block.
- Cross-rule ping-pong between two users' rules (only per-rule caps bound it).
- Origin-chain re-orgs after Reactive observed the log (Reactive treats observed events as canonical).
- Reactive Network validator or callback-proxy compromise.
- Token contracts that are malicious but on our pinned list (list is tiny: USDC + our test mUSDC).
- Multi-wallet capacity griefing (not fully defended). One owner is held to MAX_SCHEDULE_RULES_PER_OWNER (2) schedule rules per executor, and every schedule rule expires within MAX_SCHEDULE_EXPIRY_DAYS (7 testnet / 14 mainnet), but four wallets can still fill an executor's 8 schedule slots. Token-received slots are keyed by the owner's own address, so they can't be filled by others. Impact: other users get `CapacityReached` on schedules until the rules expire and someone cancels them (D10).
- Fee drain through a watched NFT contract that emits fake `Transfer` logs from the owner's address (A11): each log costs one Lasna reaction and one callback, paid by our engine and executor, while the attacker pays only gas on a testnet. No per-ref forward cap on the engine (ROADMAP). Not tested live.
- A leaked hosted-bot token or a Cloudflare account takeover (A12, A13): we can rotate the secrets, but we can't recall a phishing message already sent, and we can't un-expose a wallet ↔ chat table already read.
- Telegram itself, and anyone who can read the user's Telegram chats, sees every alert.
- - Engine owner key compromise (could add a malicious executor to the trusted list; mitigated only by the user's own allowance and the executor's per-rule checks on *its* rules).

## Not analysed at all
- MEV around executor transfers.
- Economic sustainability of who pays REACT/ETH fees beyond the hackathon (we fund them).
- Formal verification of the contracts. Not audited.
