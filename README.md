# Alkawari

**Make a promise once. The chain keeps it.**

Plain-English payment promises, bills-first savings and wallet alerts, powered by Reactive Omni. Describe what you want, review a summary written by code, and authorize it with your wallet. On-chain executors enforce the limits when each trigger arrives.

[**Judging guide**](JUDGING.md) · [**Open the app**](https://alkawari.vercel.app/app) · [**Goals and bills**](https://alkawari.vercel.app/goals) · [**Watch the demo**](https://youtu.be/15j42rSDZlw) · [**Live proof**](https://alkawari.vercel.app/proof) · [**Try to break it**](https://alkawari.vercel.app/break)

Built for the **Set It and Forget It** track of the Reactive Omni Buildathon. Deployed on Base Sepolia, Unichain Sepolia and Reactive Lasna.

[![Watch Alkawari's live demo](https://img.youtube.com/vi/15j42rSDZlw/hqdefault.jpg)](https://youtu.be/15j42rSDZlw)

The video demonstrates payment promises and wallet watches. The latest goals-and-bills flow is available in the [live app](https://alkawari.vercel.app/goals), with its own [public execution proof](https://alkawari.vercel.app/proof#income-to-goals-controlled-live-proof).

## Start here

For the complete evaluation route and evidence map, open the [judging guide](JUDGING.md).

1. **Watch a real execution.** Open [Proof](https://alkawari.vercel.app/proof) and follow an origin payment through Reactive to its destination-chain result. No wallet connection is required to inspect it.
2. **Write a promise.** Open [Make a promise](https://alkawari.vercel.app/app), connect a testnet wallet and add a contact. Review the code-written terms, simulate, authorize and inspect the chain read-back.
3. **Explore goals and bills.** Review a plan that pays a bill before savings, stops savings at its target and shares a spending budget with other goals plans. Inspect the [completed controlled run](https://alkawari.vercel.app/goals/1301/1) and its receipts.
4. **Challenge the planner.** In [Try to break it](https://alkawari.vercel.app/break), compare the model's draft, the verifier's decision and the outcome without verification.

## What you can build

| Capability | What the user controls |
|---|---|
| **Payment promises** | Pay a contact when USDC arrives, on the same supported chain or another supported action chain. Set the amount, daily cap and expiry. |
| **Bills-first savings** | Fund ordered recurring bills before savings. A due bill must fit in full; savings can receive a partial payment and stops exactly at its target. |
| **Shared goals budgets** | Set a daily budget and protected balance across your goals plans on the same executor and chain. Creating, cancelling or editing a policy preserves already charged spending. |
| **Alert-only wallet watches** | Watch an NFT leave your wallet or a USDC approval reach your chosen threshold. Watch rules cannot move tokens. |
| **Scheduled payments** | Review a recurring USDC payment with explicit timing, caps and expiry. |
| **Promise management and receipts** | Find your wallet's promises, pause or resume them, cancel, inspect funding, review allowances and download a receipt for chain comparison. |

For example, the recorded payment rule is:

> When I get USDC on Base, send 1 USDC to my sister on Unichain, max 2 a day. ([C12](CLAIMS.md))

The AI drafts structured terms. The verifier checks them. Code writes the approval summary. Your wallet authorizes the transaction. After creation, the app reads the stored rule back from the chain and checks it against the approved review.

Changing a promise follows the same review path: describe the change, inspect the diff and review the spending carry-over warning before signing. [Promise lifecycle guide](docs/PROMISE-LIFECYCLE.md).

## Income to goals: proved on public testnets

A controlled owner used the live app to approve and create goals plans, then received real testnet USDC payments. The resulting callbacks demonstrated bills-first allocation, exact target completion, a shared daily cap and a protected balance. [C30](CLAIMS.md).

| Observed behavior | Public receipt trail | Evidence |
|---|---|---|
| Bills paid before savings | [Origin](https://sepolia.basescan.org/tx/0x7abd29100d24c5904a703b8d6dca6ee2b9f4a33fd3baa6548732c67c3bd71d8a) → [Reactive](https://lasna.reactscan.net/tx/0xa5c5c1386b087c5747efb2952a7d9f356934e8122d1177db687550e54751c301) → [Result](https://sepolia.uniscan.xyz/tx/0x85923a37103d66c76c784da427bae86b19cc4072b2a7fc7c5c5bcba043221bf9) | [C30](CLAIMS.md) |
| Final partial payment reaches the savings target | [Origin](https://sepolia.basescan.org/tx/0xc539cc641a51de31bb2f85c1fbf8e0a4abe07f2edce17e9439ab555d38287a4a) → [Reactive](https://lasna.reactscan.net/tx/0x798c10e1bdeda2a0f213acc3636cdee607eb00c20875c521d17ab9fe14f62f66) → [Result](https://sepolia.uniscan.xyz/tx/0x47b22dc0685f1ea3f477c13bcc1185b41ba293d3e25a2f15a7d14b0fafc7ceba) | [C30](CLAIMS.md) |
| Shared budget refuses another payment | [Origin](https://sepolia.basescan.org/tx/0x3332f4816dde4f29d3469d449e139e261f6e28dc9a9ee73b98c6089419383401) → [Reactive](https://lasna.reactscan.net/tx/0xc40f04d770efb0e48f8c8657b97aaf0043e90920d31d2c101232d61f255d489e) → [Result](https://sepolia.uniscan.xyz/tx/0x94e929131467df4c1114913e9bc3c17c6f72dedb2f2b5aaec340dcfec6a7b2f0) | [C30](CLAIMS.md) |
| Protected balance refuses a payment | [Origin](https://sepolia.basescan.org/tx/0x212c0226a3feea4f92243aa3a6bc02c3bce7e2fb6900ac63788e1f40d4e84083) → [Reactive](https://lasna.reactscan.net/tx/0xcdbbd2e8f9f43586f6912311456c7b382c36d719cdc6cc3f2a5a5e7fa3605a8e) → [Result](https://sepolia.uniscan.xyz/tx/0x678c01f721fd6811aed467257c2e755fc89047c328eb09a211c92cf8504cf9f7) | [C30](CLAIMS.md) |

The savings target received only its remaining 0.005 USDC on the final allocation. Separate plans consumed the same 0.03 USDC daily budget; later callbacks recorded `WALLET_DAILY_CAP`. After a policy edit preserved charged spending, another callback recorded `PROTECTED_BALANCE`. [C30](CLAIMS.md).

The proof plans are now closed and their token approvals revoked. The [generated report](evidence/goals/live-proof/report.json) includes historical balance checks, stored summary commitments and every correlated transaction. Reproduce the public-chain checks without a key or signature:

```bash
npx tsx scripts/goals/live/verify.ts
```

The shared policy covers goals payments on the selected executor and chain. It does not restrict legacy promises, other approvals or direct wallet spending. [Goals guide](docs/GOALS.md).

## Payments and watches: follow the receipts

| Recorded outcome | Public receipt trail | Evidence |
|---|---|---|
| Base income triggers a payment on Unichain | [Origin](https://sepolia.basescan.org/tx/0xe2ae97e899d23977490ce1a7daef4480938db883616eca4c925b321755d0ce1e) → [Reactive](https://lasna.reactscan.net/tx/0x1597afa2d49ccefdf722a174e4832da88f183a89271160237e394a3c3cb5f8dd) → [Paid](https://sepolia.uniscan.xyz/tx/0xa6015e89a3756b4cafe401e55dbcbbb59063559319c0b1c09f099c128e10db4a) | [C12](CLAIMS.md) |
| Exhausted daily caps refuse on both chains | [Origin](https://sepolia.basescan.org/tx/0xf9844ad77153936935dfd5712bb476778aa4d54ba16465d739113e1033bd3426) → [Reactive](https://lasna.reactscan.net/tx/0xf11240232cdd8f138b7be4ed072be949b50a9c5627a9db60872ef09a9ff02bf3) → [Base refusal](https://sepolia.basescan.org/tx/0x37ed707622ba4319d779152493c6c2c353ee32df750007d040811708f5c9fc11) / [Unichain refusal](https://sepolia.uniscan.xyz/tx/0x69dd64edfae69fba677f78644ab029784118c7bf1491009b0a1bc98a869af7f7) | [C9](CLAIMS.md), [C12](CLAIMS.md) |
| An NFT outflow raises an alert | [Origin](https://sepolia.basescan.org/tx/0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622) → [Reactive](https://lasna.reactscan.net/tx/0xcf8b3ee5107a770e1268a950fc38869fabe4494ca12175b49df6d7b236dd9fc8) → [Alert](https://sepolia.basescan.org/tx/0x2cf62c880b0ad7727c9f41c1c1e7480248258c448facdf3587c7a270f20f48ac) | [C23](CLAIMS.md) |
| A qualifying USDC approval raises an alert | [Origin](https://sepolia.basescan.org/tx/0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b) → [Reactive](https://lasna.reactscan.net/tx/0x9f9ec693829300ad6161ad0da8bac2dc0df3644aaed064da56c04098c905968f) → [Alert](https://sepolia.basescan.org/tx/0x63c1cc4928764fbf1671a523f8c04d53bebf2fef00af0f672545d575bd26c9b8) | [C24](CLAIMS.md) |

Hosted Telegram delivery is deployed and recorded for the payment and watch flows. [Delivery evidence and screenshots](evidence/telegram/), [C26](CLAIMS.md). Goals-specific Telegram delivery is on the [roadmap](ROADMAP.md).

The full receipt archive, including retired deployments and below-threshold approval checks, is available in [Proof](https://alkawari.vercel.app/proof), [the recorded runs](briefing/REALITY_SPIKES.md) and [the loop index](evidence/loops.csv).

## Verification and engineering

| Published result | Scope and source |
|---|---|
| **0 unsafe plans accepted across 180 benchmark item-runs** | Published runs only, spanning 135 distinct sentences. [C22](CLAIMS.md). |
| **2.5 s median Base → Unichain execution** | The recorded sample contains 4 testnet results. [C11](CLAIMS.md), [measurements](evidence/latency.json). |
| **37 of 37 watch-code mutants killed** | Hand-written mutation campaign on deployment 3's contract source. [C27](CLAIMS.md). |
| **12 invariants checked at depth 200 over 512 runs per suite** | Engine, executor and watch campaign; separate goals contracts are outside this campaign. [C28](CLAIMS.md). |
| **Exact source matches for deployment 3** | Creation and runtime bytecode checked through Sourcify. [C29](CLAIMS.md). |

The clean-clone release gate covers TypeScript, lint, unit and contract tests, browser flows, builds, bundle checks and secret scanning. [Release-gate evidence](evidence/goals/gate-2026-12-05T16-29-46Z.json).

Live receipts, planner benchmarks and local invariant campaigns establish different properties. [CLAIMS.md](CLAIMS.md) records each result's method and coverage; [THREAT_MODEL.md](THREAT_MODEL.md) describes the trust boundaries. The contracts have not undergone an independent audit.

## How Reactive Omni fits

```mermaid
flowchart LR
  A[Your sentence] --> B[AI drafts structured terms]
  B --> C[Deterministic verifier]
  C --> D[Code-written approval summary]
  D --> W[Your wallet authorizes]
  W --> X[Executor on Base or Unichain]
  T[Payment, schedule or wallet event] --> E[Reactive Omni engine on Lasna]
  E --> P[Authenticated callback proxy]
  P --> X
  X --> R[Payment, alert or named refusal]
  X --> V[App reads back stored terms]
```

Planning uses the model provider. Once authorized, execution uses Reactive and the destination-chain contracts; Alkawari's backend is outside that execution path. Executors authenticate callbacks and enforce their payment limits at settlement.

Cross-chain rules spend funds already available on the action chain. They do not bridge the incoming tokens. Payment and watch rules use deployment 3; goals use a separate engine and executors.

## Deployments

**Payment promises and wallet watches — deployment 3**

Every contract below is verified on Sourcify as an exact match, creation and runtime bytecode ([C29](CLAIMS.md)).

| Contract | Chain | Address | Sourcify |
|---|---|---|---|
| Engine (`AlkawariEngine`) | Reactive Lasna | [`0x1222F30d72E3f02393De018B0F918891a7e725CE`](https://lasna.reactscan.net/address/0x1222F30d72E3f02393De018B0F918891a7e725CE) | [exact match](https://repo.sourcify.dev/5318007/0x1222F30d72E3f02393De018B0F918891a7e725CE) |
| Executor (`AlkawariExecutor`) | Base Sepolia | [`0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487`](https://sepolia.basescan.org/address/0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487) | [exact match](https://repo.sourcify.dev/84532/0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487) |
| Executor (`AlkawariExecutor`) | Unichain Sepolia | [`0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372`](https://sepolia.uniscan.xyz/address/0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372) | [exact match](https://repo.sourcify.dev/1301/0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372) |
| DEMO NFT (`DemoNFT`, demo only) | Base Sepolia | [`0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68`](https://sepolia.basescan.org/address/0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68) | [exact match](https://repo.sourcify.dev/84532/0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68) |

All addresses, including the retired deployments: [`contracts/addresses.json`](contracts/addresses.json).

**Goals and bills — separate live testnet deployment**

| Contract | Network | Address |
|---|---|---|
| Goals engine | Reactive Lasna | [0xe672482daC639546d2D53bf3E536A62A475eDbC1](https://lasna.reactscan.net/address/0xe672482daC639546d2D53bf3E536A62A475eDbC1) |
| Goals executor | Base Sepolia | [0x9f27d732038D61b2eBFB38Ed67aDa81bD2721391](https://sepolia.basescan.org/address/0x9f27d732038D61b2eBFB38Ed67aDa81bD2721391) |
| Goals executor | Unichain Sepolia | [0xd8DC1BD05bfD4267140214f8d2F814B2523306bC](https://sepolia.uniscan.xyz/address/0xd8DC1BD05bfD4267140214f8d2F814B2523306bC) |

[Goals manifest and creation receipts](contracts/goals-addresses.json) · [Deployment and publication evidence](evidence/goals/rollout.json) · [Live execution report](evidence/goals/live-proof/report.json)

## Product scope

Alkawari focuses on understandable payment commitments, savings goals and wallet watches. Expanding the supported actions means expanding what a wallet authorizes and what the contracts must verify.

| Outside the current scope | What it would require |
|---|---|
| Automated trading and swaps | Settlement-time price checks, pinned routers, slippage bounds and deadlines to handle volatility and liquidity changes. |
| Visual branching and arbitrary workflows | Deterministic review of every branch, bounded actions and execution evidence for each path. The goals allocator instead uses a fixed priority order. |
| Cross-chain token bridging | Explicit bridge custody, finality, delivery and recovery guarantees. |
| Lending, borrowing and leverage | Position accounting, collateral and oracle checks, liquidation handling and exit controls. |
| Inactivity-based inheritance | Beneficiary authorization, owner check-ins, cancellation and grace periods; silence alone is insufficient authorization. |
| NFT trading and custody | Asset-specific valuation, settlement and custody controls. NFT watches remain alert-only. |

An observed event and its destination callback settle at different moments. Prices and liquidity can change in between, so a future trading action would need to check acceptable conditions again at settlement. These are application risks, not a claim that the underlying blockchain is unstable. [Reactive callbacks](https://dev.reactive.network/callback-contracts), [swap safety](https://developers.uniswap.org/docs/protocols/v3/guides/swapping/single-hop-swapping).

See [operating limits](LIMITS.md) and [planned additions](ROADMAP.md).

## Run locally

Use Node 24 and Foundry. Install the pinned dependencies and contract submodules:

```bash
git clone --recurse-submodules https://github.com/DrApkFile/Alkawari.git
cd Alkawari
npm ci
```

Set `GROQ_API_KEY` in an untracked `app/.env.local`, then start the app:

```bash
npm run dev -w @alkawari/app
```

Run the repository checks:

```bash
npm run gate
```

For individual checks and reproducible evidence, see [the deployment guide](docs/DEPLOY.md), [goals guide](docs/GOALS.md) and [claims ledger](CLAIMS.md). Live service health is available at [Status](https://alkawari.vercel.app/status).
