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

## Not defended against
- A user who deliberately creates a rule sending to an attacker's address they typed themselves.
- Cross-rule ping-pong between two users' rules (only per-rule caps bound it).
- Origin-chain re-orgs after Reactive observed the log (Reactive treats observed events as canonical).
- Reactive Network validator or callback-proxy compromise.
- Token contracts that are malicious but on our pinned list (list is tiny: USDC + our test mUSDC).
- Engine owner key compromise (could add a malicious executor to the trusted list; mitigated only by the user's own allowance and the executor's per-rule checks on *its* rules).

## Not analysed at all
- MEV around executor transfers.
- Economic sustainability of who pays REACT/ETH fees beyond the hackathon (we fund them).
- Formal verification of the contracts. Not audited.
