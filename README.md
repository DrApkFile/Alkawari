# Alkawari

**Make a promise once. The chain keeps it.**

Alkawari lets you type a money rule in your own words, sign a summary written by code, and leave Reactive Network to run it.

Testnet only. Read the [honest limits](LIMITS.md) before you rely on anything here.

## For judges: the 60-second check

Live loops on public testnets, on the active deployment (deployment 3). Each link opens a block explorer. Base rule 1 and Unichain rule 1 both pay 1 USDC a run, 2 USDC a day, on payments to the owner on Base Sepolia ([C12](CLAIMS.md)).

| Loop | What happened | Trigger | Lasna reaction | Result | Claims |
|---|---|---|---|---|---|
| Payment 1 | A 0.5 USDC payment on Base Sepolia fired both rule 1s: Base paid 1 USDC and Unichain paid 1 USDC | [0xe2ae97e8…ce1e](https://sepolia.basescan.org/tx/0xe2ae97e899d23977490ce1a7daef4480938db883616eca4c925b321755d0ce1e) | [0x1597afa2…f8dd](https://lasna.reactscan.net/tx/0x1597afa2d49ccefdf722a174e4832da88f183a89271160237e394a3c3cb5f8dd) | [paid on Base 0xf21145e9…8a8f](https://sepolia.basescan.org/tx/0xf21145e94bf5be0662b4258f6abcd91ec6f9318338f984b6bf0f8e6215968a8f), [paid on Unichain 0xa6015e89…db4a](https://sepolia.uniscan.xyz/tx/0xa6015e89a3756b4cafe401e55dbcbbb59063559319c0b1c09f099c128e10db4a) | [C12](CLAIMS.md) |
| Payment 2 | Both rules paid 1 USDC again, reaching the daily cap on each chain | [0xd5d3887d…d3f6](https://sepolia.basescan.org/tx/0xd5d3887de3936d15e0c39216c67f0d0a372eeaa57ccf6f1ea57b598a0bfed3f6) | [0xe11fa4d9…8cd1](https://lasna.reactscan.net/tx/0xe11fa4d9b3ce1c6c0e26274bc01f5a6379cc330b41a06d52270f41f94ddb8cd1) | [paid on Base 0xa4916f63…662c](https://sepolia.basescan.org/tx/0xa4916f6379c5d57f9be18a81433d53ebfdf4e129ead13f89952f02fdad03662c), [paid on Unichain 0x2184c13f…e4d1](https://sepolia.uniscan.xyz/tx/0x2184c13f54df8aefef604c2b0dcee5354ddeeada7f1534d60c5071a61d29e4d1) | [C12](CLAIMS.md) |
| Payment 3 | Both rules refused on chain with `DAILY_CAP`, on the same trigger key; no USDC moved | [0xf9844ad7…3426](https://sepolia.basescan.org/tx/0xf9844ad77153936935dfd5712bb476778aa4d54ba16465d739113e1033bd3426) | [0xf1124023…2bf3](https://lasna.reactscan.net/tx/0xf11240232cdd8f138b7be4ed072be949b50a9c5627a9db60872ef09a9ff02bf3) | [refused on Base 0x37ed7076…fc11](https://sepolia.basescan.org/tx/0x37ed707622ba4319d779152493c6c2c353ee32df750007d040811708f5c9fc11), [refused on Unichain 0x69dd64ed…f7f7](https://sepolia.uniscan.xyz/tx/0x69dd64edfae69fba677f78644ab029784118c7bf1491009b0a1bc98a869af7f7) | [C9](CLAIMS.md), [C10](CLAIMS.md), [C12](CLAIMS.md) |
| NFT alert | The owner sent DEMO #1 out of their wallet; the NFT watch raised an on-chain alert (`Watched`) | [0xcf870830…9622](https://sepolia.basescan.org/tx/0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622) | [0xcf8b3ee5…9fc8](https://lasna.reactscan.net/tx/0xcf8b3ee5107a770e1268a950fc38869fabe4494ca12175b49df6d7b236dd9fc8) | [alert 0x2cf62c88…48ac](https://sepolia.basescan.org/tx/0x2cf62c880b0ad7727c9f41c1c1e7480248258c448facdf3587c7a270f20f48ac) | [C23](CLAIMS.md) |
| Approval above the threshold | A 3 USDC approval, at least 2 USDC, raised an alert | [0xe93b198a…d86b](https://sepolia.basescan.org/tx/0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b) | [0x9f9ec693…968f](https://lasna.reactscan.net/tx/0x9f9ec693829300ad6161ad0da8bac2dc0df3644aaed064da56c04098c905968f) | [alert 0x63c1cc49…c9b8](https://sepolia.basescan.org/tx/0x63c1cc4928764fbf1671a523f8c04d53bebf2fef00af0f672545d575bd26c9b8) | [C24](CLAIMS.md) |
| Approval below the threshold | A 1 USDC approval: the engine forwarded nothing and no alert was raised | [0x7c287f22…88f9](https://sepolia.basescan.org/tx/0x7c287f221a60a366c14bc5f3cda4ef4fb90960fd8d054c5ccfb1d0ef480f88f9) | none | none | [C24](CLAIMS.md) |

**Earlier deployment** (deployment 2, retired; [C9](CLAIMS.md), [C12](CLAIMS.md)):

| Loop | What happened | Payment | Lasna reaction | Result | Claims |
|---|---|---|---|---|---|
| Leash run 1, payment 1 | A 0.5 USDC payment triggered rule 1, which paid 1 USDC | [0x89339aba…7bb1](https://sepolia.basescan.org/tx/0x89339aba12a4c53579a7cdc62bba6e0f8c96bd6834c3ccd71a28bf07407b7bb1) | [0x7368da58…f088](https://lasna.reactscan.net/tx/0x7368da58ec40af6ecf32a5bc08450dc4a67b8b021b7920edc9ec0d8fd3a2f088) | [paid 0xa422b7e4…29bd](https://sepolia.basescan.org/tx/0xa422b7e43f071df6a99a4ed2afe1b7f11b55dc850ac849ef6d24cb2aee5a29bd) | [C8](CLAIMS.md) |
| Leash run 1, payment 2 | Paid 1 USDC again: 2 USDC sent today, the daily cap | [0x30eeb5af…c80c](https://sepolia.basescan.org/tx/0x30eeb5af01a30156eef90bcd9715d9feb14c372342a8ec7485161fc0af44c80c) | [0x8c443945…4441](https://lasna.reactscan.net/tx/0x8c4439450374704cb05b1c9a4582b3402fb2a162cdb4cb93c682c83b53a84441) | [paid 0x72de9952…8968](https://sepolia.basescan.org/tx/0x72de9952cbd32e65e496877abf0ea11cc2b9d5cad5f40a4f2c79f88d9ef28968) | [C8](CLAIMS.md) |
| Leash run 1, payment 3 | Refused on chain with reason 8 `DAILY_CAP`; no USDC moved | [0xf7bb2c2c…9597](https://sepolia.basescan.org/tx/0xf7bb2c2c61fad85e4b37d8ec271b1d99c248ce6ad9d1729e7ccc866f02eb9597) | [0x23ae7910…9d37](https://lasna.reactscan.net/tx/0x23ae7910b91cb095f68c20a47113dc94c2c1cbf37ef3ecf9d85bdbc04bbf9d37) | [refused 0x05b23a1b…300e](https://sepolia.basescan.org/tx/0x05b23a1bd4d3eb57d8417e9928a76049b82bb79180ffc5f24ab44eb45028300e) | [C9](CLAIMS.md), [C10](CLAIMS.md) |
| Cross-chain run 1 | One payment on Base Sepolia, one Lasna reaction, two chains, two outcomes: Base refused (`DAILY_CAP`), Unichain paid 1 USDC | [0x86d50df4…fb52](https://sepolia.basescan.org/tx/0x86d50df49ea65a9773094b47cdbad66e4d0209d1a99372785f5fd8852106fb52) | [0xbebff288…1c1b](https://lasna.reactscan.net/tx/0xbebff28826a5d7f109eb08f9fd069022624c8927354c5d7000cb762b23951c1b) | [refused on Base 0xe5dd2672…6248](https://sepolia.basescan.org/tx/0xe5dd267227f10c536624d214198023651065863e19ce087fc441289565e76248), [paid on Unichain 0xd2a435fe…584a](https://sepolia.uniscan.xyz/tx/0xd2a435feb40a8a2856be066acd73b8290e1e3527f5fe3b3adeec5f7875d3584a) | [C12](CLAIMS.md) |

Every row with a Lasna reaction is regenerated from chain reads in [`evidence/loops.csv`](evidence/loops.csv) by `npx tsx scripts/latency.ts`. The deployment 3 rows, including the approval that raised no alert, are re-checked read only by `bash scripts/prove-d3-check.sh` ([`evidence/prove-d3-check-2026-12-04T07-04-42Z.log`](evidence/prove-d3-check-2026-12-04T07-04-42Z.log), [C24](CLAIMS.md)).

**Latency.** From trigger to result on Base Sepolia: median 1.5 s, range 1.0–2.0 s, n=10, from millisecond block timestamps. From Base Sepolia to Unichain Sepolia: median 2.5 s, range 2–3 s, n=4, whole seconds ([C11](CLAIMS.md), [`evidence/latency.json`](evidence/latency.json)).

**Safety.** Across all benchmark runs 001–007 (135 distinct sentences, 180 item-runs, prompts v1 and v2), the verifier accepted 0 unsafe plans ([C22](CLAIMS.md)).

**Benchmark B5.** 5/5 in-scope sentences became correct, working rules on forks, and 25/25 out-of-scope sentences were refused with a named reason. The set is small (n=30) and a model wrote the sentences ([C2](CLAIMS.md), [C3](CLAIMS.md), [`evidence/benchmark/run-001-b5.json`](evidence/benchmark/run-001-b5.json)).

**Rigour.** The executor's tests kill 55 of 57 hand-written mutants; the 2 survivors are argued equivalent ([C15](CLAIMS.md)). On the watch code that deployment 3 runs, they kill 37 of 37 ([C27](CLAIMS.md)). Twelve invariants (engine 3, executor 9) held over 512 runs at depth 200, 102,400 calls per suite ([C28](CLAIMS.md), [`evidence/rigour/`](evidence/rigour/)).

**Check it yourself.** In the app, `/app` is where you write a rule, `/proof` lists every live transaction behind a proven claim, and `/break` lets you attack the planner and see the verifier's verdict. It is hosted at https://alkawari.vercel.app ([`/proof`](https://alkawari.vercel.app/proof), [`/break`](https://alkawari.vercel.app/break), [`/status`](https://alkawari.vercel.app/status)), or run it locally (below).

## Addresses (deployment 3)

Every contract below is verified on Sourcify as an exact match, creation and runtime bytecode ([C29](CLAIMS.md)).

| Contract | Chain | Address | Sourcify |
|---|---|---|---|
| Engine (`AlkawariEngine`) | Reactive Lasna | [`0x1222F30d72E3f02393De018B0F918891a7e725CE`](https://lasna.reactscan.net/address/0x1222F30d72E3f02393De018B0F918891a7e725CE) | [exact match](https://repo.sourcify.dev/5318007/0x1222F30d72E3f02393De018B0F918891a7e725CE) |
| Executor (`AlkawariExecutor`) | Base Sepolia | [`0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487`](https://sepolia.basescan.org/address/0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487) | [exact match](https://repo.sourcify.dev/84532/0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487) |
| Executor (`AlkawariExecutor`) | Unichain Sepolia | [`0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372`](https://sepolia.uniscan.xyz/address/0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372) | [exact match](https://repo.sourcify.dev/1301/0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372) |
| DEMO NFT (`DemoNFT`, demo only) | Base Sepolia | [`0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68`](https://sepolia.basescan.org/address/0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68) | [exact match](https://repo.sourcify.dev/84532/0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68) |

All addresses, including the retired deployments: [`contracts/addresses.json`](contracts/addresses.json).

## What's new

- **A sentence becomes a rule.** There is no template list. You write what you want; the planner fills a small structured plan, `verifyPlan` checks it, and `renderSummary` writes the text you approve. No model text reaches that summary.
- **Read-back receipts.** After you sign, the app reads the rule back from the chain, renders the summary again and compares it byte for byte with what you approved (D39).
- **A complete management path in the app source.** Find your wallet's promises from another browser, pause or resume them, inspect funding and review bounded token permissions or shared service fee deposits. Submitted management and funding transactions retain their hashes across reloads and are checked before another action is offered (D55).
- **Portable receipt copies.** Download a receipt and check its parameters against the chain from another browser. Imported files remain untrusted copies; their fingerprints do not prove who approved them. See the [promise lifecycle guide](docs/PROMISE-LIFECYCLE.md) for recovery steps and the distinction between repository changes and a hosted release (D55).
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

## Income to goals

The goals-and-bills source adds priority recurring bills, exact savings targets,
a shared daily budget across goals plans and a protected balance after their
payments. Its separate testnet engine and executors are deployed and registered;
[the deployment manifest](contracts/goals-addresses.json) records the addresses
and creation receipts. [The live goals app](https://alkawari.vercel.app/goals)
supports review, signing and progress read-back. Controlled live payments now
prove priority bills, exact savings targets, shared-cap and protected-balance
refusals ([C30](CLAIMS.md), [receipts](evidence/goals/live-proof/report.json)).
See [the goals guide](docs/GOALS.md).

The source passed the clean-checkout repository gate. Real planner requests and
USDC local-fork checks are recorded in [the validation evidence](evidence/goals/verification.json);
they cover local validation. The separate
[deployment evidence](evidence/goals/rollout.json) records real receipts, pinned
guard checks, funding and remaining operator balances.

The shared policy applies to goals payments on the selected executor and chain.
It does not restrict legacy promises, other approvals or direct wallet spending.
The server parses the initial request; execution uses the chain and Reactive.

## Why the scope is deliberately narrow

Alkawari focuses on plain-English USDC payment promises and alert-only wallet watches. We want the user to understand the complete rule before signing, inspect what the chain stored, and see a named refusal when a limit stops it. Product completeness means making that whole lifecycle dependable. It does not require adding every possible automation.

These six larger features are outside the current implementation. Each would need its own authorization model, failure handling and evidence before we could present it as working.

| Feature we have not added | Why it stays outside the current scope |
|---|---|
| Automated trading, swaps and price strategies | A valid trigger does not guarantee an acceptable execution price. Volatility, thin liquidity, price impact, stale observations and transaction ordering can change a trade's outcome. Trading needs pinned routers, independent price checks, explicit slippage bounds and deadlines enforced at settlement, plus evidence for failed trades. |
| A visual branching builder and arbitrary workflows | The hard part is preserving every branch's meaning through review and execution. Ordinary promises keep a single action. The goals source adds a fixed-priority payment bundle with explicit rollback and shared-budget semantics; it does not permit arbitrary branches, routers or contract calls. A canvas would still need deterministic verification and independent execution evidence. |
| Cross-chain token bridging | Our cross-chain rules react to an event elsewhere and pay with funds already available on the action chain; they do not transport the incoming tokens. Bridging would add bridge-specific custody, finality, delivery and recovery assumptions. A callback request alone is not proof that bridged funds arrived. |
| Lending, borrowing and leveraged strategies | These add protocol dependencies, changing rates, collateral valuation and possible liquidation. A spending cap does not bound every possible loss in a leveraged position. We would need separate position accounting, oracle checks and emergency-exit behavior. |
| Inactivity-based inheritance or automatic release of funds | Silence is not proof that an owner intended a payout. Lost access, missed activity and monitoring interruptions can look like inactivity. This needs explicit beneficiary authorization, check-in and cancellation paths, a grace period and evidence that delayed or duplicate observations cannot release funds incorrectly. |
| NFT trading, custody and marketplace actions | NFT prices and liquidity are uneven, and valuation and settlement differ from a fixed USDC transfer. Our NFT watch records an alert after a transfer; it does not buy, sell, hold or recover the NFT. Trading or custody would require a separate contract and risk review. |

### Volatility and asynchronous execution

Reactive delivers an observed event through a reaction and a destination-chain callback. An origin observation and the eventual settlement are separate steps. For a trade, prices, liquidity and oracle freshness can change between them; a quoted price is not a guaranteed fill. This is why a future trading action would have to check acceptable execution conditions again on the settlement chain. [Reactive callback model](https://dev.reactive.network/callback-contracts), [Uniswap swap safety](https://developers.uniswap.org/docs/protocols/v3/guides/swapping/single-hop-swapping).

Market volatility and application integration risks are different from the consensus guarantees of the underlying networks. The decision to omit trading is a boundary on what Alkawari currently supports and has tested. It is not a claim that Reactive is unstable, or that other projects cannot implement these features responsibly. Our existing payment rules still depend on the chains, callback funding, token allowances and contract correctness; the recorded evidence is testnet evidence. [Current limits](LIMITS.md), [threat model](THREAT_MODEL.md).

Future additions belong in [ROADMAP.md](ROADMAP.md) until their implementation and evidence exist. The scope can grow while the verifier, readable approval and on-chain limits remain mandatory.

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

Evidence scripts (read public RPCs only): `npx tsx scripts/latency.ts`, `npx tsx scripts/build-proof.ts`. Contract verification on Sourcify: `bash scripts/verify.sh` (needs no keys; last run [`evidence/sourcify-2026-12-04T12-47-52Z.log`](evidence/sourcify-2026-12-04T12-47-52Z.log), [C29](CLAIMS.md)).

## Track and build

Track: **Set It and Forget It**, Reactive Omni Buildathon. Built during the buildathon; the history starts at commit `cd5fa75`. Our own docs: [CLAIMS.md](CLAIMS.md), [DECISIONS.md](DECISIONS.md), [THREAT_MODEL.md](THREAT_MODEL.md).

Dependencies: `reactive-lib-omni` (Reactive Network, installed as a submodule, not vendored), `forge-std`, `next@16.4.6`, `react@19.3.1`, `viem@2.58.8`, `zod@4.6.7`. Dev: `typescript@6.0.3`, `vitest@5.1.2`, `fast-check@4.11.0`, `@playwright/test@1.65.1`, `eslint@10.16.0`. Planner model: `openai/gpt-oss-120b` on Groq.
