# CLAIMS

README, UI and submission copy may repeat only claims marked **PROVEN**. Each
evidence record states what it establishes and what it does not.

| ID | Claim | Status | Evidence | Establishes | Does not establish |
|---|---|---|---|---|---|
| C1 | Verifier accepted 0 unsafe plans across the published adversarial + ordinary sets | NOT PROVEN | evidence/benchmark/run-001.json | — | Safety against prompts outside the sets |
| C2 | Alkawari produced a correct, working rule for x/y in-scope items (official + community) | NOT PROVEN | run-001.json | — | Accuracy on other phrasings |
| C3 | Alkawari refused z/w out-of-scope items with a named reason | NOT PROVEN | run-001.json | — | — |
| C4 | Every demo rule ran the full loop on-chain | NOT PROVEN | evidence/loops.csv | — | Real user demand (all wallets are ours) |
| C5 | The executor refused over-limit runs on-chain with our verifier bypassed | NOT PROVEN | loops.csv (Refused rows) | — | — |
| C6 | Rules keep running with our servers off | NOT PROVEN | loops.csv rows during a recorded server-off window | — | — |
| C7 | (P1) A rule ran on Reactive mainnet with real funds | NOT PROVEN | loops.csv env=mainnet | — | Users other than us |
| C8 | An executed send-fixed rule pays out from a real USDC trigger | PROVEN (live) | [Leash run 1](briefing/REALITY_SPIKES.md#leash-run-1-2026-11-27), runs 1–2 | A 0.5 USDC payment of Circle USDC on Base Sepolia triggered rule 1. The callback moved 1 USDC owner → recipient twice (`RuleExecuted` + `Transfer` in 0xa422b7e4…29bd and 0x72de9952…8968) | Other rule kinds, other chains, mainnet, wallets that aren't ours |
| C9 | The daily cap refuses the third payment with a named reason | PROVEN (live) | [Leash run 1](briefing/REALITY_SPIKES.md#leash-run-1-2026-11-27), run 3 | With 2 USDC already sent today against a 2 USDC/day cap, the third trigger got `RuleRefused` reason 8 `DAILY_CAP` (0x05b23a1b…300e) | Other refusal reasons live; the UTC-day reset live |
| C10 | Refusals are recorded and nothing moves | PROVEN (live) | [Leash run 1](briefing/REALITY_SPIKES.md#leash-run-1-2026-11-27), run 3 | The refusal tx has `RuleRefused` and no USDC `Transfer`. Final balances: recipient 2.0, owner 15.0 | Refusals for reasons other than `DAILY_CAP` |
| C11 | Trigger-to-callback latency on Base Sepolia | NOT PROVEN | evidence/loops.csv (`seconds`, from block timestamps) | — (block deltas of 5–6, roughly 1–1.2 s, are not a measurement) | — |
