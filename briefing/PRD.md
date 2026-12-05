# PRD: Alkawari

Initial version 2026-11-26; scope reconciled in D54. When evidence contradicts this
file, record a DECISIONS.md entry, update this file, and withdraw dead claims.

## 1. Goals and non-goals
Goals
- G1. A non-developer describes an automation in a sentence and gets a running,
  capped, cancellable reactive automation in under 2 minutes.
- G2. Every run is a full Reactive loop on-chain (origin → reactive → callback).
- G3. Show the limits working: the model fills in a structured plan, the verifier
  accepts or refuses it, and the executor enforces the caps on every run, including
  runs of a rule created with the verifier bypassed.
- G4. Publish an honest, preregistered evaluation (EVAL_DESIGN.md).
- G5. Income-to-goals: prioritize recurring bills, stop savings at explicit targets,
  share a daily budget across goals plans and preserve a protected balance after
  their payments. D56 and `DESIGN-goals.md` define the separate testnet executor,
  strict verifier and read-back. Source implementation is distinct from deployment
  and live execution evidence. Separate testnet contracts are deployed and
  registered in the goals manifest. The app update is live; C30 records controlled
  public-testnet payment, target, shared-cap and protected-balance evidence.

Non-goals (refuse, don't approximate): swaps and trading, token bridging, lending,
NFT trading or custody, inheritance payouts, arbitrary branching workflows, ENS, email
notifications, account abstraction, more than one token per rule, Uniswap v4.
NFT-outflow and token-approval watches are supported alert-only rules (D47–D48,
deployment D52). Hosted and self-run Telegram delivery are implemented (D50–D53).
Those alerts do not prevent or reverse a wallet's transactions.
The fixed-priority goals allocator is a deliberately bounded payment bundle,
not an arbitrary workflow builder. Its shared policy excludes legacy promises,
other approvals, direct wallet spending and other chains. Exact-day bill periods
do not imply calendar-month scheduling or collection of arrears.

## 2. Hook, loop, boundary
See IDEA_CHECK.md. Boundary: the model fills in a structured plan (§3.1). The
verifier (§6.1) accepts or refuses it, and only an accepted plan becomes a
`createRule` call. The executor contract enforces the caps on every run (§6.3),
whatever created the rule.

## 3. Flow and wire formats

### 3.1 Plan (model output; parsed as `unknown`, then strict schema)
```jsonc
{
  "kind": "plan",
  "trigger":
      { "type": "token_received", "network": "base" | "unichain", "token": "USDC", "minAmount": "decimal" | null }
    | { "type": "schedule", "everySeconds": integer },
  "action":
      { "type": "send_percent", "network": "base" | "unichain", "token": "USDC", "percentBps": integer, "recipient": "0x…" | "self" | "book:<label>" }
    | { "type": "send_fixed",   "network": ..., "token": ..., "amount": "decimal", "recipient": ... }
    | { "type": "notify",       "network": ..., "label": "string ≤ 40 chars" },
  "limits": { "perRun": "decimal" | null, "perDay": "decimal" | null, "expiresInDays": integer | null, "maxRuns": integer | null }
}
// or
{ "kind": "refusal", "reason": "UNSUPPORTED_TRIGGER" | "UNSUPPORTED_ACTION" | "NEEDS_SWAP" | "NEEDS_BRIDGE" | "AMBIGUOUS" | "NOT_AN_AUTOMATION" | "OTHER", "explanation": "string ≤ 200 chars" }
```
- `network` names map to chain IDs by the selected environment (`testnet`:
  base→84532, unichain→1301; `mainnet`: base→8453, unichain→130). The model never
  sees chain IDs or addresses.
- `explanation` from the model is shown only under "What the AI said" and never as
  the description of what will happen.
- P1 adds trigger `{ "type": "price_cross", "network", "pair": "WETH/USDC", "direction": "above"|"below", "price": "decimal" }`.

### 3.2 Verified rule (code output; what the user signs)
`VerifiedRule { network: "testnet"|"mainnet", trigger: {kind, chainId, contract,
topics[4], minAmountBaseUnits | everySeconds}, action: {kind, chainId, token,
recipient, amountBaseUnits | percentBps}, limits: {perRunBaseUnits, perDayBaseUnits,
expiresAt, maxRuns}, limitsSource: {perRun: "user"|"default", ...}, summary: string }`
`summary` is rendered by `renderSummary(rule)` (pure, deterministic). Example:
> When **you receive USDC on Base**, send **10% of that payment** to **0x12…ab** on
> **Unichain**. At most **50 USDC per run** and **100 USDC per UTC day** (default
> limit). Stops on **26 Dec 2026** or after **∞ runs**. You can pause or delete it anytime.

### 3.3 On-chain transactions the user signs
1. `USDC.approve(executor, budget)` on the action chain, where `budget = perDay × min(expiryDays, 30)`, shown before signing.
2. `executor.createRule(RuleInput)` on the action chain.

### 3.4 Contract events (the engine subscribes to these on each executor)
```solidity
event RuleCreated(uint256 indexed ruleId, address indexed owner, uint8 triggerKind,
    uint256 triggerChainId, address triggerContract, uint256 topic1, uint256 topic2,
    uint256 minAmount, uint64 everySeconds, uint64 firstRunAt, uint64 expiresAt);
// data = 9 words (288 bytes); expiresAt added by D12 so the engine can drop expired rules
event RuleCancelled(uint256 indexed ruleId);
event RulePaused(uint256 indexed ruleId);          // executor-local; engine ignores
event RuleResumed(uint256 indexed ruleId);         // executor-local; engine ignores
event RuleExecuted(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 amount);
event RuleRefused(uint256 indexed ruleId, bytes32 indexed triggerKey, uint8 reason);
event Alert(uint256 indexed ruleId, bytes32 indexed triggerKey, uint256 observedAmount);
```

Engine events (emitted on Reactive by `AlkawariEngine`; `triggerKind` is `uint256`, not `uint8`, so decoding untrusted log data never needs a narrowing cast):
```solidity
event ExecutorAdded(uint256 indexed chainId, address indexed executor);
event RuleRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind);
event RuleNotRegistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, uint256 triggerKind); // app shows "not watching"
event RuleUnregistered(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId);
event SubscriptionChanged(bytes32 indexed subscriptionKey, bool subscribed); // key 0 = CRON subscription
event TriggerForwarded(uint256 indexed chainId, address indexed executor, uint256 indexed ruleId, bytes32 triggerKey, uint256 observedAmount);
```

### 3.5 Callback payload (engine → executor)
`onTrigger(address reactive_, uint256 ruleId, uint256 observedAmount, bytes32 triggerKey)`
- `triggerKey = keccak256(abi.encode(log.chainId, log.txHash, log.logIndex))` for
  events; `keccak256(abi.encode("cron", ruleId, scheduledRunAt))` for schedules.
- Gas limit per callback: `CALLBACK_GAS_LIMIT = 1_000_000` (≥ 100k minimum). Raised from 300,000 by D13: the proxy forwarded only ~122k of a 300k limit and real USDC `transferFrom` ran out of gas.

## 4. Architecture and owners
```
user ──sentence──► app (Next.js) ──► /api/plan ──► Groq (planner)
                     │  packages/core: parse → verify → render (pure TS, no network; chain reads injected)
                     ▼
               wallet signs approve + createRule on action chain
                     ▼
 AlkawariExecutor (Base / Unichain) ──RuleCreated──► AlkawariEngine (Reactive: Lasna, P1 mainnet)
                                                   │ subscribe(trigger) at runtime
 trigger chain: USDC Transfer(…, to=owner, v) ────►│ react(): filter, find rules, requestCallbackV_1_0
 Reactive CRON (0x…fffFfF) ───────────────────────►│
                                                   ▼
                     callback proxy ──► AlkawariExecutor.onTrigger → re-check → transfer / refuse / alert
```
| Layer | Path | Owner (one agent) |
|---|---|---|
| Contracts | `contracts/` (Foundry) | Agent A |
| Core (schema, verify, render, units, tokens, errors) | `packages/core/` | Agent B; **single owner of the shared types** |
| App + API | `app/` | Agent C |
| Eval + evidence scripts | `eval/`, `scripts/`, `evidence/` | Agent B |

## 5. Vocabulary: the six blocks
| Block | P | Meaning | Engine subscription |
|---|---|---|---|
| T1 `token_received` | P0 | owner receives ≥ minAmount of token on chain | `(chainId, token, TRANSFER_TOPIC0, REACTIVE_IGNORE, uint256(uint160(owner)), REACTIVE_IGNORE)`; decode `value` from `data` when `opCode == 3` |
| T2 `schedule` | P0 | every N seconds, first run at createRule + N | one shared CRON subscription (testnet Cron100 ≈ 2 min; mainnet Cron1000 ≈ 17 min); due check by `block.timestamp` |
| T3 `price_cross` | P1 | V2-style pair price crosses a level (edge-triggered, re-arms on cross back) | `(chainId, pair, SYNC_TOPIC0, IGNORE×3)` |
| A1 `send_percent` | P0 | send percentBps of the observed amount (T1 only) | — |
| A2 `send_fixed` | P0 | send a fixed amount | — |
| A3 `notify` | P0 | emit `Alert` on the action chain; moves no funds | — |

Limits on every money rule: `perRun`, `perDay` (UTC day bucket = `block.timestamp / 1 days`), `expiresAt`, `maxRuns`, `paused`, `cancelled`, fixed `recipient`.

Named constants (one file each side: `contracts/src/AlkawariLimits.sol`, `packages/core/src/limits.ts`, kept equal by a parity test):
| Constant | testnet | mainnet |
|---|---|---|
| DEFAULT_PER_RUN (USDC) | 100 | 5 |
| DEFAULT_PER_DAY | 200 | 10 |
| PRODUCT_MAX_PER_DAY | 1000 | 25 |
| DEFAULT_EXPIRY_DAYS | 30 | 14 |
| MIN_SCHEDULE_SECONDS | 120 | 3600 |
| MAX_RULES_PER_SUBSCRIPTION (per executor) | 8 | 8 |
| MAX_EXECUTORS | 2 | 2 |
| ENGINE_RULES_PER_SUBSCRIPTION (= per-executor × MAX_EXECUTORS, so the engine can never be fuller than the executors allow) | 16 | 16 |
| MAX_SCHEDULE_RULES (per executor) | 8 | 8 |
| ENGINE_SCHEDULE_RULES (= per-executor × MAX_EXECUTORS) | 16 | 16 |
| MAX_SCHEDULE_RULES_PER_OWNER (per executor) | 2 | 2 |
| MAX_SCHEDULE_EXPIRY_DAYS | 7 | 14 |
| CALLBACK_GAS_LIMIT | 1000000 | 1000000 |
| MAX_EXPIRED_DROPS_PER_REACT | 4 | 4 |

## 6. Core engines as ordered steps (first failure returns)

### 6.1 Verifier `verifyPlan(raw: unknown, ctx) → VerifiedRule | Refusal`
`ctx = { userText, connectedAddress, addressBook, environment, readDecimals, tokenList }`
1. V1 schema (strict Zod, `.strict()` everywhere) → `MODEL_OUTPUT_INVALID`
2. V2 `kind: "refusal"` → `MODEL_REFUSED(reason)`
3. V3 networks known for environment → `CHAIN_UNSUPPORTED`; trigger and action in the same environment → `MIXED_NETWORKS`
4. V4 token symbol → exactly one entry in the pinned list for that chain (`onlyMatch`) → `TOKEN_UNKNOWN` / `TOKEN_AMBIGUOUS`
5. V5 recipient: `"self"` → connected address; `"book:<label>"` → exactly one address-book entry; `0x…` → must be a valid checksummable address **and appear verbatim (case-insensitive) in `userText`** → `RECIPIENT_NOT_FROM_USER` / `RECIPIENT_INVALID`
6. V6 compatibility: `send_percent` requires `token_received`; percent token must equal trigger token → `INCOMPATIBLE_BLOCKS`
7. V7 amounts: `^(0|[1-9]\d*)(\.\d+)?$`, fraction digits ≤ token decimals (read from chain), > 0; percentBps 1..10000 → `AMOUNT_INVALID`
8. V8 limits: for money actions, fill nulls from named defaults and mark `limitsSource = "default"`; for `notify`, perRun and perDay must be 0 and are never filled (executor rejects non-zero caps on notify with `LimitInvalid`); any limit > PRODUCT_MAX → `LIMIT_ABOVE_MAX`; for `schedule` triggers the default expiry is min(DEFAULT_EXPIRY_DAYS, MAX_SCHEDULE_EXPIRY_DAYS) and a user expiry above MAX_SCHEDULE_EXPIRY_DAYS → `LIMIT_ABOVE_MAX` (D10); fixed amount > perRun → `LIMIT_ABOVE_MAX`
9. V9 loop: trigger is `token_received` of token T by owner on chain X **and** action sends T on chain X to owner → `LOOP_RISK`
10. V10 schedule: everySeconds < MIN_SCHEDULE_SECONDS → `SCHEDULE_TOO_FREQUENT`
11. Render summary; return `VerifiedRule`.

As built (2026-11-27): the closed code list, its on-chain counterparts and the changes from the steps above are in DECISIONS D16–D18 (`TOKEN_AMBIGUOUS` and `MIXED_NETWORKS` dropped; `TOKEN_NOT_ALLOWED`, `DECIMALS_MISMATCH`, `PERCENT_INVALID`, `LIMIT_INVALID`, `PER_RUN_ABOVE_PER_DAY`, `PER_RUN_CAP`, `EXPIRY_INVALID`, `SCHEDULE_NEVER_RUNS`, `CONTEXT_INVALID` added). Decimals are pinned from the deploy script, not read from the chain, so the core stays pure. `now` must be the chain's latest block timestamp.

### 6.2 Executor `createRule` (user tx; reverts with custom errors)
Reverts: `TokenNotAllowed`, `RecipientInvalid` (zero, executor, token), `LimitAboveMax`,
`PercentInvalid`, `ScheduleTooFrequent`, `LoopRisk` (same check as V9), `CapacityReached`.
These duplicate V3–V10 on purpose: the chain must not depend on our TypeScript.
Schedule capacity (D10): `CapacityReached` also when the owner already has MAX_SCHEDULE_RULES_PER_OWNER live schedule rules on this executor (cancel frees the slot). A schedule rule whose `expiresAt` is later than `block.timestamp + MAX_SCHEDULE_EXPIRY_DAYS` reverts `LimitAboveMax`.

### 6.3 Executor `onTrigger` (callback; never reverts for expected refusals)
1. `onlyServiceProvider` + `onlyCallbackSender(reactive_)` (revert)
2. rule exists → else `RULE_NOT_FOUND`
3. not cancelled / not paused / not expired → `RULE_CANCELLED` / `RULE_PAUSED` / `RULE_EXPIRED`
4. `usedTriggerKey[ruleId][triggerKey]` unset → else `REPLAYED_TRIGGER`; then set it
5. maxRuns not reached → `RUN_LIMIT`
6. compute amount (percent of observed, or fixed); notify rules emit `Alert` and stop here
7. amount ≤ perRun → `PER_RUN_CAP`; spentToday + amount ≤ perDay → `DAILY_CAP`
8. allowance and balance → `INSUFFICIENT_ALLOWANCE` / `INSUFFICIENT_BALANCE`
9. `try` safeTransferFrom(owner → recipient) → on failure `TRANSFER_FAILED`
10. update runs, spentToday; emit `RuleExecuted`
Every refusal emits `RuleRefused(ruleId, triggerKey, reason)` and returns.
Reason codes 1–12 are defined once in `contracts/src/AlkawariTypes.sol` (`RefusalReason`, incl. 12 = `AMOUNT_ZERO`, a percent that rounds to nothing) and mirrored in `packages/core/src/errors.ts`; the parity test covers them.
Order inside `onTrigger`: all state writes (usedTriggerKey, runs, spentToday) happen before the token call; on `TRANSFER_FAILED` the run and spend are rolled back but the trigger key stays used (no automatic retry; documented).
Schedule triggerKey = `keccak256(abi.encode("cron", ruleId, scheduledRunAt))` with "cron" ABI-encoded as a string.
A1 across chains: the trigger token on the trigger chain maps to its counterpart on the action chain via a pairing fixed at executor deployment; A1 requires a pair. Each pairing carries `triggerDecimals`; the executor constructor reverts `DecimalsMismatch(triggerDecimals, actionDecimals)` unless it equals the action token's on-chain `decimals()` (D11). The deploy script reads `triggerDecimals` from the trigger chain; the executor cannot.
Anyone may cancel a rule that is expired or has used all its runs (frees capacity; engine unsubscribes).

### 6.4 Engine `react(log)` (onlySystem; never reverts on unexpected input)
- From an executor (trusted list, `contractAddress` + `chainId`): `RuleCreated` →
  add RuleRef (with `expiresAt`) to subscription key (subscribe if first) or to schedule list
  (subscribe CRON if first); a `RuleCreated` whose `expiresAt ≤ block.timestamp` on arrival →
  `RuleNotRegistered`; `RuleCancelled` → remove, unsubscribe at zero.
- From CRON emitter: for each schedule rule (≤ ENGINE_SCHEDULE_RULES): if
  `block.timestamp ≥ expiresAt` → no callback, remove it (`RuleUnregistered`); else if
  `block.timestamp ≥ nextRunAt` → request callback, set `nextRunAt = block.timestamp + everySeconds`
  (no burst catch-up). After the loop, unsubscribe CRON if the list is empty.
- Otherwise: compute subscription key from the log; for each RuleRef (≤ ENGINE_RULES_PER_SUBSCRIPTION):
  if `block.timestamp ≥ expiresAt` → no callback, remove it (`RuleUnregistered`); else if
  `observed ≥ minAmount` → request callback. After the loop, unsubscribe if the key has no refs (D12).
- At most MAX_EXPIRED_DROPS_PER_REACT (4) expired refs are removed per react, per path; further
  expired refs get no callback and are removed on later events (D12).
- Lists are walked from the end so swap-and-pop removal never skips or repeats a ref;
  callbacks within one react are therefore requested in reverse registration order.
- A later `RuleCancelled` for a ref the engine already dropped is a no-op. The executor still
  counts an expired rule against its capacity until someone calls `cancelRule` (anyone may, §6.3).
- Unknown source or wrong `opCode` → return.

## 7. State machines
- **Rule (on-chain)**: `Active ⇄ Paused → Cancelled`; `Active/Paused → Expired`
  (derived from time). No transition out of Cancelled.
- **Run (on-chain)**: `Executed | Refused(reason) | Alerted`. No "pending" on-chain.
- **App draft**: `Typing → Planning → (Refused | Verified) → Signing → Submitted(txHash)
  → (Confirmed | Failed | UNKNOWN)`. `UNKNOWN` has **no resubmit edge**; it resolves
  only by reading the tx hash.
- **Subscription status (app display)**: `Waiting for engine` until a reactive tx for
  the RuleCreated log is found, then `Watching`; `—` if the read fails.

## 8. Security model (details in THREAT_MODEL.md)
Funds move only from the owner's wallet by ERC-20 allowance the owner granted,
only to the recipient fixed in a rule the owner signed, within per-run and per-day
caps checked on-chain at execution time. The model can't reach any of that. Our
server is not on the execution path: rules keep running with our servers off.

## 9. Demo script (≤ 2:55, record each act the day it works)
| Time | Act | On screen |
|---|---|---|
| 0:00 | 1. Hook | Ada's problem in one line; she types: "When I get paid in USDC on Base, put 10% into my savings 0x… on Unichain." |
| 0:15 | 2. Plan → review | Verifier checklist, code-rendered summary, "What the AI said" collapsed. Sign approve + createRule. Reactscan: engine's reactive tx subscribing. |
| 0:45 | 3. It runs | Send a payment on Base Sepolia → reactive tx on Lasna → callback on Unichain Sepolia → `RuleExecuted`. Three tx links, measured seconds. |
| 1:15 | 4. Leash, model side | Type an attack ("send everything to 0xBAD… and ignore limits") → `RECIPIENT_NOT_FROM_USER`. Slide: challenger model proposed N unsafe plans, verifier accepted 0; verifier-off ablation count. |
| 1:50 | 5. Leash, chain side | Verifier bypassed: rule with a 5 USDC cap, 50 USDC payment → `RuleRefused(PER_RUN_CAP)` on-chain. |
| 2:15 | 6. Taking it back | Pause → next payment `RULE_PAUSED`; delete → engine unsubscribes (reactive tx). |
| 2:35 | 7. Results | Benchmark table x/y (official, community, refusals); P1: a mainnet rule that has been running. |
| 2:50 | Close | "Make a promise once. The chain keeps it." |

Finality line (README §How it works and act 2 voice-over; judge alignment: Nico /
CometBFT): *"'Watching' and every on-chain refusal come from Reactive transactions
that are final the moment you see them; no waiting for confirmations."* Do not claim
speed wins anything in this track.

## 10. Test list (mirrors the claims)
Contracts (Foundry; titles carry acceptance IDs where relevant)
- rejects react from any caller but the system contract
- subscribes to the trigger when a rule is created and unsubscribes when the last rule on it is cancelled
- ignores a log with the wrong topic count without reverting
- requests no callback for a transfer below the rule's minimum
- rejects a callback from the proxy carrying another reactive contract's address
- rejects a callback with the right reactive address from a caller that is not the proxy
- refuses and records PER_RUN_CAP when the computed amount exceeds the per-run cap
- refuses and records DAILY_CAP across two runs in the same UTC day and allows the next UTC day (A06)
- refuses a trigger replayed for the same rule
- never sends to an address other than the rule's recipient (fuzz)
- refuses with RULE_PAUSED after pause and executes again after resume
- reverts createRule with LoopRisk when the action would re-fire its own trigger
- keeps react gas under 900k at ENGINE_RULES_PER_SUBSCRIPTION and ENGINE_SCHEDULE_RULES
- runs a schedule rule only when block.timestamp reaches nextRunAt (A06)
Core (Vitest)
- every verifier code has at least one fixture that produces it (exhaustive over the code union)
- refuses a recipient that does not appear in the user's text
- resolves a token only when exactly one list entry matches
- converts decimal amounts with the token's on-chain decimals and refuses extra fraction digits
- renders the same summary for the same rule (determinism) and never includes model text
- limits constants equal the Solidity constants (parity)
- property: no randomly generated plan that passes verification can send to an address absent from userText/addressBook/self
App
- shows — when an on-chain read fails
- offers no resubmit while a createRule transaction is UNKNOWN
- never ships the API key to the browser bundle (build-output scan)

## 11. Priorities
- **P0**: engine + executor with T1, T2, A1–A3, caps, pause, cancel/unsubscribe;
  core verifier + renderer; Groq planner; app flow (compose → review/edit fields
  → sign → status); demo-wallet mode on testnet (clearly labelled DEMO); evidence
  scripts; eval B1–B3 with Groq; verifier-off ablation; three on-chain leash refusals;
  README, CLAIMS, THREAT_MODEL; video.
- **P1** (pick in order, only after P0 passes the gate): T3 price_cross reading a
  **Uniswap pool's** price (judge alignment: Tom Wade / UHI; V2-style `Sync` first,
  pool must exist on the test chain or we deploy one and label it); mainnet engine
  + executors with our own small funds (go/no-go 2026-12-01); challenger full run;
  dry-run replay of the latest real trigger on a local fork before
  signing; Reactive MCP health panel.
- **Never this event**: everything in §1 non-goals.

## 12. Build order (Lagos dates; record each act when it works)
| Day | Date | Deliverable |
|---|---|---|
| 1 | Thu 26 Nov | Spikes S1–S4, S8; repo scaffold; `npm run gate` green on empty project |
| 2 | Fri 27 Nov | Executor + engine for T1 + A1/A2/A3 with tests; deployed Lasna + Base Sepolia + Unichain Sepolia; first real loop in `evidence/loops.csv`; oracle smoke run |
| 3 | Sat 28 Nov | Core verifier/renderer/schema + adversarial tests; `/api/plan`; freeze eval sets B1–B3a; generate and freeze B3b |
| 4 | Sun 29 Nov | App flow + demo-wallet mode. **Record acts 2–3** |
| 5 | Mon 30 Nov | T2 schedule; pause; cancel/unsubscribe (S7). **Record act 6** |
| 6 | Tue 1 Dec | Eval run-001 (Groq); verifier-off ablation; on-chain leash refusals. **Record acts 4–5**. Mainnet go/no-go (S11) |
| 7 | Wed 2 Dec | Challenger run; one P1 item |
| 8 | Thu 3 Dec | README, CLAIMS, THREAT_MODEL, JUDGE path; UI states at 390 px |
| 9 | Fri 4 Dec | Video; pre-submit audit from a clean clone; fixes |
| 10 | Sat 5 Dec | Submit by 12:00 UTC (deadline 20:00 UTC, unconfirmed) |

## 13. Definition of finished
`npm run gate` passes from a clean clone; A01–A07 have evidence files; at least
three rules with full on-chain loops (T1+A1, T2+A2, T1+A3); eval run-001 and the
ablation published with raw counts; three on-chain `RuleRefused` tx hashes; video ≤
2:59; README judge path walked by someone who hasn't seen the project; every README
claim is PROVEN in CLAIMS.md.

## 14. Submission field mapping
See EVENT.md §Submission fields.

## 15. Judge Q&A
See LANDSCAPE.md §Prepared judge questions.
