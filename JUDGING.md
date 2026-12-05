# Judging Alkawari

**Track: Set It and Forget It — Reactive Omni Buildathon**

[Watch the demo](https://youtu.be/15j42rSDZlw) · [Open the app](https://alkawari.vercel.app/app) · [Goals and bills](https://alkawari.vercel.app/goals) · [Public receipts](https://alkawari.vercel.app/proof)

Alkawari turns plain-English payment promises into wallet-authorized rules with code-written approval summaries and on-chain limits. It also supports bills-first savings and alert-only wallet watches.

## Recommended walkthrough

1. **Watch the recorded demo.** It shows the payment promise, chain read-back, wallet watches and verifier challenge. The newer goals flow is available separately in the live app and public proof.
2. **Inspect a complete Reactive loop.** On [Proof](https://alkawari.vercel.app/proof), follow an origin transaction through the Lasna reaction to its destination-chain callback. Inspect both successful payments and named refusals. [C12](CLAIMS.md).
3. **Inspect goals execution.** The [goals proof](https://alkawari.vercel.app/proof#income-to-goals-controlled-live-proof) shows bills paid before savings, exact target completion, a shared daily budget and a protected-balance refusal. The [completed plan](https://alkawari.vercel.app/goals/1301/1) remains readable after cancellation. [C30](CLAIMS.md).
4. **Challenge the verifier.** Open [Try to break it](https://alkawari.vercel.app/break) and compare the model draft, verifier verdict and result without verification. The page distinguishes recorded examples from live requests.
5. **Review an authorization.** In the app, connect a testnet wallet, add a contact and describe a promise. Inspect its code-written summary and approval budget before signing. [Lifecycle guide](docs/PROMISE-LIFECYCLE.md), [goals guide](docs/GOALS.md).

Public proof inspection requires no wallet connection, funding or signature. Creating a rule requires the appropriate testnet balances, token permissions and service funding described in the guides.

## Evidence map

| What to inspect | Where to inspect it |
|---|---|
| Working payments across supported chains | [Live receipt trails](https://alkawari.vercel.app/proof), [C12](CLAIMS.md) |
| Bills-first allocation and goals spending controls | [Generated live goals report](evidence/goals/live-proof/report.json), [C30](CLAIMS.md) |
| NFT and token-approval watches | [Recorded watch receipts](briefing/REALITY_SPIKES.md), [C23 and C24](CLAIMS.md) |
| Hosted Telegram delivery | [Recorded screenshots](evidence/telegram/), [C26](CLAIMS.md) |
| Deterministic verification and published benchmarks | [Claims and methods](CLAIMS.md), [evaluation design](briefing/EVAL_DESIGN.md) |
| Mutation tests and invariant campaigns | [Rigour evidence](evidence/rigour/), [C27 and C28](CLAIMS.md) |
| Contract addresses and deployment receipts | [Payment/watch manifest](contracts/addresses.json), [goals manifest](contracts/goals-addresses.json) |
| Current service health | [Status](https://alkawari.vercel.app/status) |

## Architecture and scope

The model drafts structured terms; deterministic code verifies them and writes the approval summary. The wallet authorizes the transaction. Reactive Omni observes eligible events and requests authenticated callbacks. Destination-chain executors enforce payment limits at settlement; Alkawari's backend is outside that execution path.

Cross-chain payments use funds already available on the destination chain. Goals budgets cover goals plans on the same executor and chain. Wallet watches report events and cannot move tokens or reverse transactions.

This is a public-testnet release with controlled execution proofs. The contracts are not independently audited. The [claims ledger](CLAIMS.md) separates live, local and benchmark evidence; [operating limits](LIMITS.md) and the [threat model](THREAT_MODEL.md) describe the current boundaries. Goals-specific Telegram delivery remains on the [roadmap](ROADMAP.md).
