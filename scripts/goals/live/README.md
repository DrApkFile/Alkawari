# Controlled live goals proof

The published run used fresh testnet wallets and the live Alkawari app. It did
not replace RPCs, impersonate the callback proxy or call `onTrigger` directly.
Public addresses, reviews, signed intent hashes, receipts, events, screenshots
and historical chain checkpoints are under `evidence/goals/live-proof/`.
Earlier failed attempts remain in that directory.

Run the read-only reproduction from the repository root:

```bash
npx tsx scripts/goals/live/verify.ts
```

This checks the recorded origin transfers, SYSTEM envelopes, delivered log
records, engine forwards, callback results, creation commitments, historical
USDC balances and policies, final cancellations, revocations and deployer reserves.
It needs public RPC access and the committed evidence; it does not need wallet
keys, passwords or permission to sign. It rewrites the current generated report
and preserves a failed recheck separately if an assertion or RPC read fails.

The capture tooling is deliberately separate from that read-only check. `run.ts`
offers the recorded browser, payment, snapshot and collection stages. Its signing
path loads testnet keys only when needed, from the private configuration directory
outside the repository. Browser state is private there too. The permitted browser
transactions come from an independently verified review or an exact bounded
management request. Signed hashes are journaled before broadcasting. An existing
label blocks a new submission, so an unknown receipt must be inspected before retrying.

The completed run should not be replayed by sending more transactions. Its plans
are closed, allowances are zero, and the recorded payment labels already exist.
Starting another signing run needs fresh wallets, a new evidence directory and a
reviewed budget. Do not change deployment manifests or reuse a wallet with unknown
existing promises. Unused proof and recipient funds remain under the operator's
private keys; returning USDC to an existing wallet can trigger unrelated promises.

These are controlled examples. They establish the cases in C30, not planner
accuracy, real-user demand, mainnet safety, a security audit, bill-period rollover,
schedule execution, hostile-token behavior or goals Telegram delivery.
