# Goals and bills

Income-to-goals groups priority bills and target-limited savings under a shared
goals spending policy. The source passed the clean-checkout repository gate;
[verification evidence](../evidence/goals/verification.json) records its scope.
The separate testnet engine and executors are deployed and registered, with their
creation receipts in [the manifest](../contracts/goals-addresses.json).
[Deployment evidence](../evidence/goals/rollout.json) records activation and
funding checks. [The app update is live](https://alkawari.vercel.app/goals).
[Controlled live proof](../evidence/goals/live-proof/report.json) establishes
priority payments, target completion, shared-cap and balance-floor refusals for
this testnet run ([C30](../CLAIMS.md)). Existing promises and alert-only
watches keep their contracts.

## Review a plan

Open `/goals`, connect your wallet, and add real recipients to your contacts.
Describe fixed USDC bills first, then your savings targets in priority order.
Recipients must differ from your paying wallet. Choose the action chain, expiry,
per-trigger cap, plan daily cap, shared goals daily cap and protected balance.
Every spending setting is explicit; enter zero if you want no balance floor.

The model proposes entries in a strict schema. Code resolves contacts and
verbatim addresses, checks the plan and renders the summary. Unsupported requests
remain refusals. No model text supplies transaction calldata. Changing the
sentence, contacts or settings invalidates the old review.

In the configured app, approve the reviewed total allowance and create
the plan. Every call is simulated before signing. An unresolved transaction hash
stays in the browser journal across reloads; rechecking never resubmits it.
Download the checked review before leaving if browser storage is unavailable.

## What payments do

Due bills precede savings. A bill must fit in full; otherwise lower priorities
receive nothing in that trigger. Earlier selected bills can still settle.
Savings can receive a partial allocation and stop exactly at their lifetime
target. A plan containing only funded savings targets completes automatically.
Priority applies within a plan. Separate plans compete for the shared budget;
another plan can spend it first. There is no global ordering of their bills.

Bill periods are exact day intervals anchored to creation. Bills are eligible
in the first period. Missed periods do not collect arrears. Calendar months,
percent splits, arbitrary branching and trading are outside this goals format.

Allocations obey the observed payment amount or scheduled cap, the plan cap,
shared daily budget, current allowance and balance above the protected floor.
Daily budgets reset by UTC chain time. Creating, cancelling or editing policy
does not erase spending already charged that day. A policy edit requires its
current version; creating another plan cannot silently replace an existing one.

The shared policy covers this wallet's goals plans on this executor and chain.
It cannot constrain direct spending, other spenders, legacy promises or another
chain. Cross-chain triggers use USDC already available on the action chain;
incoming money is not bridged.

## Progress, failure and fees

The plan page reads progress, owner balance, allowance and policy from the chain.
It compares creation terms and the stored summary commitment with a locally
checked review when available. Without that review it does not claim a match.
Later policy changes are shown separately. Downloaded drafts alone do not prove
who created them.

The engine must register the plan and have service funding. Registration is
reported only when its event was read. Incomplete history and failed reads remain
unknown. Fee credit is shared service funding; deposits pay debt first and do not
reserve execution credit for your wallet.

All selected transfers and their counters roll back if a token transfer fails.
The callback retains replay protection and records a named refusal. Failed and
refused triggers are not retried automatically. Pausing keeps the subscription
open and can still incur fees. Cancellation is permanent. Revoking the token
allowance is separate; allowance does not expire automatically.

The existing Telegram notifier watches the ordinary promise executors. Goals
payment events are visible on their chain activity page; they do not yet produce
Telegram notifications. Local browser and fork tests are controlled validation,
distinct from the separately recorded controlled public-testnet payment proof.
