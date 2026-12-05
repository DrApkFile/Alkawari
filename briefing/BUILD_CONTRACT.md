# BUILD_CONTRACT

## Frozen decisions (changes require a DECISIONS.md entry)
- Track: Set It and Forget It.
- Ordinary promises retain the six-block language (PRD §5). D56 adds a separate
  fixed-priority goals schema and executor; arbitrary branching remains excluded.
- Each system has its own shared Reactive engine and executor per action chain.
  Goals use a new instance of the existing engine without changing deployment 3.
  An empty goals manifest means no deployment and no signing, irrespective of
  passing local tests.
- Model: Groq `openai/gpt-oss-120b`, temperature 0; challenger: one OpenRouter `:free` model named on run day.
- Testnet: Lasna + Base Sepolia + Unichain Sepolia. Mainnet (P1): Reactive + Base + Unichain.
- Daily window = UTC day bucket by `block.timestamp`.

## Never fabricate
- No placeholder data shown as real. Show `—` until a real value exists.
- No fallback that returns fake success (no hard-coded plan on model error).
- No test counts, metrics, latencies or tx hashes reported before they are produced.
- Demo/seed data and the DEMO wallet are labelled as demo in the UI and docs.

## No silent fallback
- No `|| default` on values that matter; validate config at startup (missing key ⇒ refuse to start).
- No empty `catch`. Every caught error is handled, typed, or rethrown.
- Default limits are filled only by V8 and always shown as "default limit".
- No automatic switch to another model during a user request.

## Traceable numbers
Every reported number records: denominator, run ID, git commit, environment
(testnet/mainnet/local fork), and classification (real / simulated / provisional).
Latencies come from block timestamps of the three tx hashes, never from wall clocks
of our own scripts alone.

## Failures stay on record
Failed runs and false results are kept in `evidence/`. Claims that don't replicate
are demoted in CLAIMS.md, not deleted.

## Protected critical path
`contracts/src/AlkawariExecutor.sol` (`onTrigger`, `createRule`),
`contracts/src/AlkawariEngine.sol` (`react`), `packages/core/src/verify/*`,
`packages/core/src/render/*`, `app/src/app/api/plan/*`. No change merges without
the gate passing.

## Code bar
`references/code-bar.md` in the research skill; summarised in CLAUDE.md.
Planning quality does not excuse code quality.

## Gate
`npm run gate` from a clean clone: forge build + test, typecheck, lint, unit tests,
claims check, parity test, secret scan.

## Proof priority (1 = most important)
1. Full on-chain loops for every demo rule (`evidence/loops.csv`).
2. Three on-chain `RuleRefused` with the verifier bypassed.
3. Eval run-001 + verifier-off ablation, raw counts.
4. Judge sandbox works in 60 seconds.
5. Challenger run.
6. Mainnet rules (P1).
