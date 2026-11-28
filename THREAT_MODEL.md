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
- Engine owner key compromise (could add a malicious executor to the trusted list; mitigated only by the user's own allowance and the executor's per-rule checks on *its* rules).

## Not analysed at all
- MEV around executor transfers.
- Economic sustainability of who pays REACT/ETH fees beyond the hackathon (we fund them).
- Formal verification of the contracts. Not audited.
