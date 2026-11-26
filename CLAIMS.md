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
