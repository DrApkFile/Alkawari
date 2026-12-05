# ROADMAP (not built; never shown as built)

- Swaps as an action (needs slippage limits and a pinned router per chain).
- Price-cross trigger (P1 this event if time allows).
- Dry-run replay of the latest real trigger on a local fork before signing (P1).
- Reactive MCP health panel (P1, depends on spike S10).
- Per-user prepaid fee budgets so the operator doesn't fund REACT/ETH.
- ENS / address book sync; off-chain notifications.
- More networks from the Reactive mainnet list (Arbitrum, BSC, Robinhood).
- Oracle fork test for hand-written plans (`eval/oracle-ceiling.ts` reports `FORK_TEST_NOT_BUILT`; no frozen item needed it, D29).
- An in-scope set we did not write: B1 and B2 have 0 in-scope items after the oracle (D29), so C2 can't be measured on them. Candidates: B4 live judge prompts (opt-in), or sentences from an independent writer who never sees the verifier. Each would be a new, separately frozen set.
- Human labels for B1/B2 from `eval/labels/blind-sheet.csv` (the `labels.human` field is null; filling it is a new labels version and a new manifest).
- Address book for relationships: 21 of 30 B5 requests name a payee by relationship ("my landlord", "my friend Sam") that the benchmark address book (savings, mum) can't resolve, so they are refusals (D34). A larger benchmark address book would be a new, separately frozen context, not an edit to B5.
- Challenger through the identical planner pipeline: `packages/planner` calls Groq only; an OpenRouter planner transport for the challenger runs in EVAL_DESIGN is not built.
- App: DEMO wallet mode on testnet (PRD §11 P0), labelled DEMO everywhere.
- App: edit fields on the review screen (PRD §11 "compose → review/edit fields"); today the user rephrases the sentence.
- Portable receipts: bind the approved summary hash on chain, so a file can establish more than consistency with public rule parameters. Download and read-only file comparison are implemented; imported files are not authenticated signing history (D55).
- Large-wallet discovery: an owner index or indexed event service to avoid paging through every executor rule. The current getter-based inventory is bounded per read and continues on request (D55).
- Change a rule in one transaction (`replaceRule`) so there is no gap between cancel and create, and the daily count can carry over on chain (D40). Designed in `briefing/DESIGN-watch.md` A.11; cut from deployment 3 (D47). Adding it later needs a new executor (deployment 4).
- Engine-side per-rule forward cap for watch rules (e.g. per day), so a contract spamming fake logs costs callbacks only up to the cap (THREAT_MODEL A11). It would not save the reactions.
- "Start tomorrow" reminders outside the open page (browser notifications or a calendar file); today the page must be open or revisited (D40).
- Run `eval/sets/dev-change.json` against the planner and record the results (D40); it has not been run.
- `/break` quota in a shared store (Vercel KV, Upstash) so the daily cap is global across serverless instances; today it is per process (D41, docs/DEPLOY.md).
- Hosted planner-call records: with `ALKAWARI_PLANNER_RECORDS=off` (D42) a hosted deployment keeps no record of planner calls. An object store, or handing the record to the browser for download, would keep evidence without a writable filesystem.
- Trigger to Lasna reaction latency: Lasna block timestamps are whole seconds and can't be compared with Base's clock below 1 s (D45). Measuring it needs a sub-second timestamp on Lasna, or a measurement on one clock (e.g. a local observer's receive times, labelled as such).
- Hosted bot: smart-contract wallet linking (ERC-1271 / ERC-6492 signature checks); unlinking from the app as well as by /stop; a measured CPU time per cron run on Cloudflare.
- Notifier for previous deployments: it watches only the current deployment's executors.
- Landing page: self-host the hero video and the Helvetica font so `/` makes no third-party requests (today CloudFront and db.onlinewebfonts.com).
- Income-to-goals rollout (D56): record public execution proof and publish the
  app. The separate engine and executors are deployed and registered. The goals,
  priority bills, shared budget and protected-balance source is implemented and
  passed the clean-checkout gate. See `evidence/goals/verification.json` and
  `evidence/goals/rollout.json` and `briefing/DEPLOY-goals.md`. Local verification
  and deployment receipts are not public goals execution proof.
