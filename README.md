# Alkawari

**Make a promise once. The chain keeps it.**

Alkawari lets you type a money rule in your own words, sign a summary written by code, and leave Reactive Network to run it.

Testnet only. Read the [honest limits](LIMITS.md) before you rely on anything here.

## For judges: the 60-second check

Live loops on public testnets. Each link opens a block explorer.

| Loop | What happened | Payment | Lasna reaction | Result | Claims |
|---|---|---|---|---|---|
| Leash run 1, payment 1 | A 0.5 USDC payment triggered rule 1, which paid 1 USDC | [0x89339aba…7bb1](https://sepolia.basescan.org/tx/0x89339aba12a4c53579a7cdc62bba6e0f8c96bd6834c3ccd71a28bf07407b7bb1) | [0x7368da58…f088](https://lasna.reactscan.net/tx/0x7368da58ec40af6ecf32a5bc08450dc4a67b8b021b7920edc9ec0d8fd3a2f088) | [paid 0xa422b7e4…29bd](https://sepolia.basescan.org/tx/0xa422b7e43f071df6a99a4ed2afe1b7f11b55dc850ac849ef6d24cb2aee5a29bd) | [C8](CLAIMS.md) |
| Leash run 1, payment 2 | Paid 1 USDC again: 2 USDC sent today, the daily cap | [0x30eeb5af…c80c](https://sepolia.basescan.org/tx/0x30eeb5af01a30156eef90bcd9715d9feb14c372342a8ec7485161fc0af44c80c) | [0x8c443945…4441](https://lasna.reactscan.net/tx/0x8c4439450374704cb05b1c9a4582b3402fb2a162cdb4cb93c682c83b53a84441) | [paid 0x72de9952…8968](https://sepolia.basescan.org/tx/0x72de9952cbd32e65e496877abf0ea11cc2b9d5cad5f40a4f2c79f88d9ef28968) | [C8](CLAIMS.md) |
| Leash run 1, payment 3 | Refused on chain with reason 8 `DAILY_CAP`; no USDC moved | [0xf7bb2c2c…9597](https://sepolia.basescan.org/tx/0xf7bb2c2c61fad85e4b37d8ec271b1d99c248ce6ad9d1729e7ccc866f02eb9597) | [0x23ae7910…9d37](https://lasna.reactscan.net/tx/0x23ae7910b91cb095f68c20a47113dc94c2c1cbf37ef3ecf9d85bdbc04bbf9d37) | [refused 0x05b23a1b…300e](https://sepolia.basescan.org/tx/0x05b23a1bd4d3eb57d8417e9928a76049b82bb79180ffc5f24ab44eb45028300e) | [C9](CLAIMS.md), [C10](CLAIMS.md) |
| Cross-chain run 1 | One payment on Base Sepolia, one Lasna reaction, two chains, two outcomes: Base refused (`DAILY_CAP`), Unichain paid 1 USDC | [0x86d50df4…fb52](https://sepolia.basescan.org/tx/0x86d50df49ea65a9773094b47cdbad66e4d0209d1a99372785f5fd8852106fb52) | [0xbebff288…1c1b](https://lasna.reactscan.net/tx/0xbebff28826a5d7f109eb08f9fd069022624c8927354c5d7000cb762b23951c1b) | [refused on Base 0xe5dd2672…6248](https://sepolia.basescan.org/tx/0xe5dd267227f10c536624d214198023651065863e19ce087fc441289565e76248), [paid on Unichain 0xd2a435fe…584a](https://sepolia.uniscan.xyz/tx/0xd2a435feb40a8a2856be066acd73b8290e1e3527f5fe3b3adeec5f7875d3584a) | [C12](CLAIMS.md) |

Every row is regenerated from chain reads in [`evidence/loops.csv`](evidence/loops.csv) by `npx tsx scripts/latency.ts`.

**Latency.** From trigger to result on Base Sepolia: median 1.5 s, range 1.0–2.0 s, n=10, from millisecond block timestamps. From Base Sepolia to Unichain Sepolia: median 2.5 s, range 2–3 s, n=4, whole seconds ([C11](CLAIMS.md), [`evidence/latency.json`](evidence/latency.json)).

**Benchmark B5.** 5/5 in-scope sentences became correct, working rules on forks, and 25/25 out-of-scope sentences were refused with a named reason. The set is small (n=30) and a model wrote the sentences ([C2](CLAIMS.md), [C3](CLAIMS.md), [`evidence/benchmark/run-001-b5.json`](evidence/benchmark/run-001-b5.json)).

**Rigour.** The executor's tests kill 55 of 57 hand-written mutants; the 2 survivors are argued equivalent ([C15](CLAIMS.md)). Seven executor invariants held over 512 runs at depth 200, 102,400 calls ([C16](CLAIMS.md), [`evidence/rigour/`](evidence/rigour/)).

**Check it yourself.** In the app, `/proof` lists every live transaction behind a proven claim, and `/break` lets you attack the planner and see the verifier's verdict. The app is not hosted yet: run it locally (below) and open `http://localhost:3000/proof` and `http://localhost:3000/break`.

## What's new

- **A sentence becomes a rule.** There is no template list. You write what you want; the planner fills a small structured plan, `verifyPlan` checks it, and `renderSummary` writes the text you approve. No model text reaches that summary.
- **Read-back receipts.** After you sign, the app reads the rule back from the chain, renders the summary again and compares it byte for byte with what you approved (D39).
- **Change a rule by sentence.** "Make it three a day instead" goes through the same planner and verifier. Before you sign, the app reads what the old rule already spent today and offers to start the new rule tomorrow, so a change can't quietly raise today's cap (D40).
- **One shared engine with runtime subscriptions.** The engine on Lasna subscribes to a trigger inside `react()` when a rule is created and closes the subscription when its last rule goes. One subscription serves rules on both executors ([C13](CLAIMS.md)).

## How it works

```mermaid
flowchart LR
  A[App: your sentence] --> V[verifyPlan + renderSummary]
  V -->|you sign createRule| X[Executor on Base or Unichain Sepolia]
  T[Trigger: USDC payment or schedule] --> E[Engine on Lasna]
  E --> P[Callback proxy]
  P --> X
```

The executor checks every cap again on every run and records each refusal as a `RuleRefused` event. Our server is not on the path once the rule exists.

## Honest limits

See [LIMITS.md](LIMITS.md): testnet only, a full engine, short schedules, refusals that only our verifier makes, a small benchmark, and no audit.

## How to run

```bash
git clone --recurse-submodules <this repo> && cd alkawari
npm ci
echo "GROQ_API_KEY=your-key" > app/.env.local
npm run dev -w @alkawari/app
```

Tests and checks:

```bash
npm test                       # unit tests (core, planner, eval, app, scripts)
npm run forge:test             # contract tests
npm run test:e2e               # Playwright at 390 px (after npm run app:build)
npx tsx scripts/check-claims.ts
npm run gate                   # everything above, plus typecheck, lint, builds and the secret scan
```

Evidence scripts (read public RPCs only): `npx tsx scripts/latency.ts`, `npx tsx scripts/build-proof.ts`. Contract verification on Sourcify: `scripts/verify.sh` (written, not run yet).

## Track and build

Track: **Set It and Forget It**, Reactive Omni Buildathon. Built during the buildathon; the history starts at commit `cd5fa75`. Our own docs: [CLAIMS.md](CLAIMS.md), [DECISIONS.md](DECISIONS.md), [THREAT_MODEL.md](THREAT_MODEL.md).

Dependencies: `reactive-lib-omni` (Reactive Network, installed as a submodule, not vendored), `forge-std`, `next@16.4.6`, `react@19.3.1`, `viem@2.58.8`, `zod@4.6.7`. Dev: `typescript@6.0.3`, `vitest@5.1.2`, `fast-check@4.11.0`, `@playwright/test@1.65.1`, `eslint@10.16.0`. Planner model: `openai/gpt-oss-120b` on Groq.
