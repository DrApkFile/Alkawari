# Operating limits

Alkawari is deployed on public testnets. These are the current operating boundaries; detailed validation methods and coverage live in [CLAIMS.md](CLAIMS.md).

## Networks and execution

- **Testnet deployment.** Payment promises, goals and wallet watches run on Base Sepolia, Unichain Sepolia and Reactive Lasna. The recorded proofs use controlled wallets; mainnet operation is outside this release.
- **Network expansion.** The payment-and-watch deployment uses its configured executor capacity. Adding another action chain requires a separate engine deployment. [C17](CLAIMS.md).
- **Bounded schedules.** Scheduled payment rules expire within 7 days on testnet and must be recreated to continue. [C18](CLAIMS.md).
- **Cross-chain funding.** A trigger on another chain spends existing USDC on the action chain. Alkawari does not bridge tokens. Execution requires token balance, allowance and funded watching/callback services.
- **Service availability.** The app is hosted at [alkawari.vercel.app](https://alkawari.vercel.app). Planning depends on the model provider and RPC access. Authorized execution depends on the chains, contracts and service credit. [Status](https://alkawari.vercel.app/status) reports observable health.

## Permissions and budgets

- **Approval boundaries.** The deterministic verifier checks user intent before the app offers a transaction. Some intent checks, including recipient provenance, exist in the verifier; direct contract callers do not receive those app-level checks. Contract authentication and spending limits still apply. [Threat model](THREAT_MODEL.md).
- **Recipient review.** An address typed into a request is not proof of the recipient's identity. Addresses outside the contact book appear in full with a `NEW ADDRESS` warning for review.
- **Goals policy scope.** A shared goals budget and protected balance cover goals payments on the selected executor and chain. They do not constrain legacy promises, other approvals or direct wallet spending. Token allowances do not expire automatically and can be revoked separately. [Goals guide](docs/GOALS.md).
- **Bill periods and retries.** Recurring bills use exact elapsed-day periods rather than calendar months. Missed bills do not accumulate. A due bill must fit in full before lower-priority goals receive funds. Refused triggers are not automatically retried.
- **Shared service credit.** Engine and executor fee deposits fund shared services rather than a wallet-specific reserved balance. Funding does not replay refused triggers or create an automatic refund entitlement.

## Notifications and recovery

- **Hosted Telegram delivery.** The hosted service is deployed, with recorded delivery for payment and watch events. Goals-specific Telegram delivery is not part of this release. [C26](CLAIMS.md), [roadmap](ROADMAP.md).
- **Delivery timing.** Alerts wait for confirmations and polling. RPC failures or Telegram throttling can delay delivery; at-least-once delivery can produce a duplicate. Alerts report events and cannot prevent or reverse wallet transactions. [C26](CLAIMS.md).
- **Wallet linking and privacy.** Hosted linking currently supports ordinary ECDSA wallets. Linking stores the wallet-to-chat association until `/stop`; smart-contract wallets are not supported. [Privacy and trust boundaries](THREAT_MODEL.md), [bot runbook](docs/HOSTED-BOT.md).
- **Discovery and receipt recovery.** Promise discovery is paginated. Pending transaction recovery uses the hashes retained in browser storage; clearing that storage removes the local record. Imported receipts can be compared with chain parameters but do not authenticate who approved their wording. [Lifecycle guide](docs/PROMISE-LIFECYCLE.md).

## Security and measurements

The contracts have not undergone an independent audit or formal verification. Published benchmarks, mutation tests, invariant campaigns and live receipts each have defined coverage in [CLAIMS.md](CLAIMS.md). Measured testnet latency describes the recorded cases, not a performance guarantee under load or on mainnet. [C11](CLAIMS.md).
