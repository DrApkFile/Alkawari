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
| C12 | One trigger on one chain fires rules on two chains, each enforcing its own caps independently | PROVEN (live) | [Cross-chain run 1](briefing/REALITY_SPIKES.md#cross-chain-run-1-2026-11-27) | One 0.5 USDC payment on Base Sepolia (0x86d50df4…fb52) led to one Lasna reaction (0xbebff288…1c1b) that forwarded to both executors. On Base Sepolia, rule 1 was refused with reason 8 `DAILY_CAP` (0xe5dd2672…6248); on Unichain Sepolia, rule 1 paid 1 USDC (0xd2a435fe…584a). Both carry trigger key 0x91482c52…797d | More than two chains; other refusal reasons; mainnet; wallets that aren't ours |
| C13 | A subscription is shared across rules and executors | PROVEN (live) | [Unichain Sepolia part](briefing/REALITY_SPIKES.md#unichain-sepolia-part-2026-11-27), [S7](briefing/REALITY_SPIKES.md) | Registering the Unichain rule on the Base USDC trigger (Lasna 0xdb1ef207…fc6a) emitted no `SubscriptionChanged`; `subscriptionSize` of key 0x7c9d0af4…d266 reads 2 (one rule per executor), and cross-chain run 1 delivered that one subscription's event to both. S7 showed the same for two rules on one executor | Subscription limits at scale; refcount close across executors (not yet run live) |
