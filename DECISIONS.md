# DECISIONS

## D1: Track Set It and Forget It, product = sentence → capped reactive rule
Context: ~58 public entries; Track 1 crowded with polished guards/arb/settlement (Snapsettle, Hikae, Lagless, Bell…); Track 2 mostly single fixed automations; Track 2 allows Reactive mainnet.
Decision: Build Alkawari for Track 2.
Rejected: LP-protection v4 hook (Hikae, Lagless exist); solver repayment (Snapsettle exists); approval auto-revoke (Revoke.cash product, Tripwire entry); on-chain learning toxic-flow model (can't prove the claim honestly on testnet: callback latency vs arb, rule baseline likely equal, replay can't show equilibrium).
Consequence: The model is a front door; the engine and the leash are the hard core.

## D2: Rules are created on the action chain, the engine subscribes at runtime
Context: Non-developers shouldn't need REACT or a Reactive-chain transaction.
Decision: `createRule` on the executor emits `RuleCreated`; the engine subscribes to executors and subscribes to triggers from inside `react()`.
Rejected: per-user reactive contract deployment (user needs REACT and deploys); rule registration on Reactive (extra chain for the user).
Fallback if spike S3 fails: `engine.registerRule` on Reactive, user pays a Reactive tx. Record and update PRD if used.
Where: `contracts/src/AlkawariEngine.sol`, `AlkawariExecutor.sol`.

## D3: Expected refusals are recorded, not reverted
Context: Failed callbacks are billed anyway and a revert hides the reason in explorers.
Decision: `RuleRefused(ruleId, triggerKey, reason)` and return; only auth failures revert.
Consequence: Every leash refusal is a visible on-chain event judges can open.

## D4: Default limits are explicit
Context: Plans without limits are common; refusing them all is hostile.
Decision: V8 fills from named per-network constants and marks them "default limit" in the summary.
Rejected: silent defaults; refusing every plan without limits.

## D5: Free models; no runtime fallback
Decision: Groq gpt-oss-120b for users; OpenRouter `:free` only in evaluation. On 429 return PLANNER_BUSY.
Rejected: automatic fallback to another model (irreproducible, and hides failures).

## D6: UTC-day buckets for daily caps
Decision: `block.timestamp / 1 days`. Simpler and testable; shown as "per UTC day".
Rejected: rolling 24 h windows (more storage and edge cases).
