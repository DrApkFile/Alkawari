# Goals deployment and proof runbook

Status: separate testnet contracts deployed, funded and registered. Activation
verified real creation bytecode, receipts, owner, guards and authorization events.
See [the manifest](../contracts/goals-addresses.json) and
[deployment evidence](../evidence/goals/rollout.json). The app update is live;
controlled public goals execution proof is recorded in C30 and
`evidence/goals/live-proof/report.json`. Historical source validation is recorded
in [the earlier evidence](../evidence/goals/verification.json).

## Prepare

Run the clean-clone gate with `python scripts/goals/gate.py`. The fork runner is
read-only on public networks: from `contracts/`, source `.env` and run
`python ../scripts/goals/forks.py`. Its JSON records the exact fork blocks and
its logs redact environment credentials. Local forks are not live proof.

The goals engine is separate because the existing engine's executor slots are
already occupied. Deployment 3 must remain untouched. Use the `alkawari-test`
Foundry keystore and its actual owner as sender. Enter the password only at the
Foundry prompt; never put it in a command, environment variable, file or chat.

Check the deployer's native balances on Lasna and both action chains. The example
engine command below funds its reaction balance with a tenth of an lREACT; executor
commands fund their callback balances with a small explicit ETH amount. These
are operational inputs, not measured fee guarantees. Recheck prepaid reserves
and debt after deployment, and fund service providers if needed.

The completed rollout used explicit fee caps and left at least 0.2 lREACT on
Lasna and 0.002 ETH on each action chain. Before another signed operation, compare
current balances against its buffered gas limit, fee cap, transferred funding and
these reserves. Stop and alert the operator if the balance cannot cover them.
The payer is already below those reserves and was not used. Run
`npx tsx scripts/goals/check-balances.ts` from the repository root for a read-only
balance and service-credit snapshot. It records unknown reads as unknown and exits
nonzero on warnings. It does not install a background monitor or top up accounts.

## Signed deployments

Run from the repository root:

```bash
cd contracts
source .env
forge script script/DeployGoals.s.sol:DeployGoals --sig 'deployEngine(uint256)' 100000000000000000 --rpc-url lasna --account alkawari-test --sender "$ME" --with-gas-price 125gwei --priority-gas-price 12gwei --broadcast
```

Stop if it fails. Keep the actual transaction hash and deployed address. Set
`GOALS_ENGINE` to that recorded address, then deploy the pinned action executors:

```bash
forge script script/DeployGoals.s.sol:DeployGoals --sig 'deployExecutor(address,uint256)' "$GOALS_ENGINE" 1000000000000000 --rpc-url base_sepolia --account alkawari-test --sender "$ME" --broadcast
forge script script/DeployGoals.s.sol:DeployGoals --sig 'deployExecutor(address,uint256)' "$GOALS_ENGINE" 1000000000000000 --rpc-url unichain_sepolia --account alkawari-test --sender "$ME" --broadcast
```

Set `BASE_GOALS` and `UNICHAIN_GOALS` to those actual receipt addresses. Confirm
the new engine owner and both executor guards before authorizing them:

```bash
forge script script/DeployGoals.s.sol:DeployGoals --sig 'configureEngine(address,address,address)' "$GOALS_ENGINE" "$BASE_GOALS" "$UNICHAIN_GOALS" --rpc-url lasna --account alkawari-test --sender "$ME" --with-gas-price 125gwei --priority-gas-price 12gwei --broadcast --slow
```

Configuration submits a separate `addExecutor` transaction for each chain. Keep
both hashes. Activation accepts five actual hashes, in order: engine deployment,
Base executor deployment, Unichain executor deployment, Base authorization and
Unichain authorization. From the repository root:

```bash
npx tsx scripts/goals/activate.ts "$ENGINE_TX" "$BASE_TX" "$UNICHAIN_TX" "$BASE_AUTH_TX" "$UNICHAIN_AUTH_TX"
```

Activation verifies creation bytecode against locally built artifacts, expected
deployer, success receipts, token/proxy/engine pins, engine owner and authorized
executors before writing the manifest and generated evidence. Rebuild, test and
review that manifest before publishing. Do not commit `.env`, keystore files,
raw unsigned constructor substitutions, or any wallet key.

## Live acceptance proof

Use a fresh, explicitly funded testnet wallet whose unrelated promises cannot
be triggered accidentally. Do not send proof payments to a wallet with unknown
legacy rules. Configure distinct bill and savings recipients. Create bounded
plans through the app, record approval and creation hashes, then observe the
actual engine registration event before triggering them.

Prove priority allocation, a final partial goal payment, competition between
separate plans under one shared cap and refusal at the protected balance. Read
owner/recipient balances, policy counters and events before and after. Check a
policy change preserves spending already charged that UTC day. Preserve failed
callbacks and refusals as evidence; do not silently retry them.

Record every real origin, reaction and callback hash separately. No local fork
hash, mocked browser receipt or manually assembled event is a public proof.
Reconcile CLAIMS only after scripts record the receipts and the result replicates.
Goals-specific Telegram delivery is not implemented; demonstrate actual chain
activity on the goals page instead of reusing ordinary-promise notifications.
