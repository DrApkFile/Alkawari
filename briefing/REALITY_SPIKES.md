# REALITY_SPIKES

Run these **before** building on each integration, on day 1–2, from the user's
machine (the planning workspace has no chain RPC access). Each spike is the smallest
call that proves the claim. Record result, date and tx hashes; pin verified
addresses in `contracts/addresses.json`.

| # | Claim (from docs/SDK) | Source | Spike | Result | Date | Decision |
|---|---|---|---|---|---|---|
| S1 | Full Omni loop works on Lasna: origin event on Base Sepolia → `react()` on Lasna → `requestCallbackV_1_0` → callback on Base Sepolia | reactive-contracts, callback-contracts docs | Deploy minimal `SpikeOrigin` (emits `Ping(uint256)`), `SpikeReactive` (subscribes in constructor, requests callback), `SpikeCallback` (AbstractCallback, records value). Emit Ping. Find the 3 tx hashes. | — | | Gate for everything |
| S2 | Unichain Sepolia callback proxy is `0x775c9B990ADe401060B78D0e98684eEf8d2466C1` | origins-and-destinations (today) **vs** `0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4` in FlowPilot / Proven READMEs | `cast code` on both on Unichain Sepolia; deploy S1's callback against the docs address and run the loop. If it fails, try the other and record. Require exactly one working answer. | — | | Pin winner |
| S3 | A reactive contract can call `SYSTEM.subscribe` from inside `react()`, and the new subscription delivers events | reactive-contracts ("subscribe … from inside react()") | `SpikeDynamic`: subscribes in constructor to `RuleCreated` on Base Sepolia; on that event, subscribes to `Ping` on Unichain Sepolia; emit Ping; expect react + callback. Measure gas of the subscribing react tx. | — | | Engine design depends on it |
| S4 | CRON events come from `0x…fffFfF` on Lasna with the documented topic0s and intervals | reactive-contracts CRON table; Heir Vault entrant's note | Subscribe to Cron100; log 5 ticks; record block numbers and timestamps. | — | | Schedule trigger |
| S5 | A callback that returns normally after recording a refusal is billed like a success; a reverting callback emits `CallbackFailure` and is also billed | economy docs | Executor spike with `refuse()` path vs `revert()` path; read `debt`/`reserves` before/after. | — | | Refusal style (record, don't revert) |
| S6 | Fee parameters (`_gasPriceCoeffPer1000`, `_extraGas`, `_maxChargeGas`) on Lasna system contract and on Base/Unichain Sepolia proxies | economy docs (defaults 1000 / 100k / 50k; proxies set per deployment) | `cast call` each getter; compute expected cost per rule run. | — | | Budget + `MIN_EXECUTOR_BALANCE` |
| S7 | Unsubscribe with the exact six arguments stops delivery | reactive-contracts | After S3, unsubscribe the Ping subscription from a react() handling `RuleCancelled`; emit Ping; expect no reactive tx within 60 s. | — | | Rule deletion |
| S8 | Groq `openai/gpt-oss-120b` honours `response_format: json_schema, strict: true` for our exact plan schema | Groq docs (yes) vs community threads (ignored / 400 `json_validate_failed`) | 20 calls with the real schema and B1 prompts; count schema-valid replies, 400s, latency, tokens per call. | — | | Prompt size; strict vs best-effort |
| S9 | OpenRouter `:free` model returns valid JSON for the same schema; daily counter readable | OpenRouter docs | 5 calls; `GET /api/v1/key` before/after. Record model ID. | — | | Challenger choice |
| S10 | Reactive MCP at `https://mcp.rnk.dev/mcp` answers `get_rc_health` / `list_subscriptions` for our engine over HTTP from a server | Reactive MCP blog (v0.1) | Call with the S1 reactive address. | — | | P1 rule-health panel; drop if it fails |
| S11 | Mainnet (P1): engine on Reactive mainnet 1597, executors on Base 8453 and Unichain 130 with proxies from the docs table | origins-and-destinations | Repeat S1 with ≤ $5 of real funds. Record cost per loop. | — | | Mainnet go/no-go (decide by 2026-12-01) |
| S12 | Real USDC on Base/Unichain mainnet: address and decimals | token lists (verify on chain) | `cast call <usdc> "symbol()" / "decimals()"` on each chain | — | | Pin in token list |

Rules:
- When a spike disagrees with docs, the live result wins; keep both on record here.
- No override flag for pinned addresses. The deploy script reads `addresses.json` and
  refuses unknown chains.
- If S3 fails: fallback design (DECISIONS D2) is that rule creation happens on
  Reactive itself (user calls `engine.registerRule` on Lasna), costing the user a
  Reactive transaction. Record and update the PRD; don't silently change.
