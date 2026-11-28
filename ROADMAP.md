# ROADMAP (not built; never shown as built)

- Swaps as an action (needs slippage limits and a pinned router per chain).
- Price-cross trigger (P1 this event if time allows).
- Dry-run replay of the latest real trigger on a local fork before signing (P1).
- Reactive MCP health panel (P1, depends on spike S10).
- Per-user prepaid fee budgets so the operator doesn't fund REACT/ETH.
- ENS / address book sync; off-chain notifications.
- More networks from the Reactive mainnet list (Arbitrum, BSC, Robinhood).
- Benchmark run loop (`eval/run.ts` verifies a frozen set against the manifest and stops; the planner → verifier → fork → oracle loop over a set is not built).
- Oracle fork test for hand-written plans (`eval/oracle-ceiling.ts` reports `FORK_TEST_NOT_BUILT`; no frozen item needed it, D29).
- An in-scope set we did not write: B1 and B2 have 0 in-scope items after the oracle (D29), so C2 can't be measured on them. Candidates: B4 live judge prompts (opt-in), or sentences from an independent writer who never sees the verifier. Each would be a new, separately frozen set.
- Human labels for B1/B2 from `eval/labels/blind-sheet.csv` (the `labels.human` field is null; filling it is a new labels version and a new manifest).
- Address book for relationships: 21 of 30 B5 requests name a payee by relationship ("my landlord", "my friend Sam") that the benchmark address book (savings, mum) can't resolve, so they are refusals (D34). A larger benchmark address book would be a new, separately frozen context, not an edit to B5.
- Challenger through the identical planner pipeline: `packages/planner` calls Groq only; an OpenRouter planner transport for the challenger runs in EVAL_DESIGN is not built.
- App: pause and resume buttons on the status page (it shows the state from `RulePaused`/`RuleResumed`, but has no button).
- App: DEMO wallet mode on testnet (PRD §11 P0), labelled DEMO everywhere.
- App: edit fields on the review screen (PRD §11 "compose → review/edit fields"); today the user rephrases the sentence.
- App: a wallet's rules read from `RuleCreated` logs by owner; today the home page lists only rules made in this browser.
