# Deployment three live proofs

`scripts/prove-d3.sh` runs the live proofs of DESIGN-watch section `C.5`, after cancelling
deployment two's live rules (section `C.6`). It sends real testnet transactions from two
keystores, so you run it:

```bash
bash scripts/prove-d3.sh
```

It asks for the `alkawari-test` (owner) and `alkawari-payer` keystore passwords once each,
keeps them in a private temporary folder deleted on exit, and checks each keystore's address
against `ME` and `PAYER` in `contracts/.env`.

## What it does, in order

| Step | Sends | Then waits for |
|---|---|---|
| Cancel deployment two's Base rule and Unichain rule | the owner's `cancelRule` on each, skipped if already cancelled | nothing |
| Owner approvals | `approve` of five USDC to each new executor, skipped if already enough | the allowance |
| Rules | four `createRule` calls through `Deploy.s.sol`: a Base send rule (one USDC a run, two a day), a Unichain cross-chain send rule, a DEMO NFT watch, a USDC approval watch (at least two USDC) | engine three's `RuleRegistered` for each |
| Leash and cross-chain runs | three payments of half a USDC from the payer to the owner on Base | both rules executed twice, then refused once with reason `DAILY_CAP` |
| NFT alert | the owner sends DEMO token one to the payer | `Watched` on the NFT rule |
| Approval alert | the owner approves the payer for three USDC, then for one | `Watched` once, and still once after two quiet minutes |
| Alert-only refusal | nothing: a simulated `createRule` of an NFT trigger with a send action | the revert `AlertOnlyTrigger` |

Each wait polls every ten seconds for up to seven minutes.

## Output

- Everything it prints is also written to `evidence/prove-d3-<time>.log`, every
  transaction hash and every matched log included. A run that stops stays on record: commit
  that log too.
- Every transaction hash is printed the moment it is sent, before any check, and saved to
  `contracts/.prove-d3.env` (not committed). A rerun checks a saved hash's receipt instead
  of sending again.
- Before creating a rule, it reads the owner's rules on chain (`getRule`, on two RPCs) and
  reuses one with the same trigger and action, taking its creation tx from `RuleCreated`.
  Saved state alone is never trusted: a saved rule must still match on chain.
- Every read after a write (receipts, `ruleCount`, allowances, the new rule's fields) is
  tried up to three times, five seconds apart, because a public RPC can answer from a block
  before the write. Event waits poll every ten seconds.
- It refuses to start in the last half hour of a UTC day, because the daily cap needs all
  three payments on one UTC day.

Run the self-run notifier (`npm run notifier`) while it runs, so the alerts also reach
Telegram, and keep the hosted bot linked.

## Checking afterwards, read only

`bash scripts/prove-d3.sh` ends with the same final checks that `bash scripts/prove-d3-check.sh`
runs on its own. That script asks for no password and refuses to send; it reads the saved
hashes in `contracts/.prove-d3.env` and writes `evidence/prove-d3-check-<time>.log`. It checks:

- each leash rule executed twice (one USDC each) and refused once with `DAILY_CAP`, with no
  `Transfer` in either refusal tx ([C9](../CLAIMS.md), [C10](../CLAIMS.md));
- the Base and Unichain rules executed and refused on the same trigger keys ([C12](../CLAIMS.md));
- the NFT watch has a `Watched` event whose origin tx is the NFT transfer, with the token ID
  ([C23](../CLAIMS.md));
- the approval watch has a `Watched` event whose origin tx is the approval above the threshold,
  with its value, and none whose origin tx is the approval below it ([C24](../CLAIMS.md)).

Watch events are matched by their origin tx and value, never counted: any approval by the
owner at or above the threshold raises an alert, including the script's own re-approval of
the executor.

## Afterwards

Tell Claude it finished. The repository work (REALITY_SPIKES sections, CLAIMS rows, `/proof`,
the latency file, and the judge audit, whose receipt check needs Base rule one of
deployment three) is done in the repository, not on chain.
