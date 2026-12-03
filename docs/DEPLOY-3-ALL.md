# Third deployment in one run

This runs every step of [DEPLOY-3.md](DEPLOY-3.md) in order, from one command. Each read-back
check there is checked by the script itself. If any check doesn't match, it prints
`STOPPED:` with the reason and sends nothing after that point. The two steps that can't be
undone (trusting each executor) only run after every check before them has passed.

## Run it

From the repository root:

```bash
bash contracts/script/deploy3-all.sh
```

It asks for:

- the `alkawari-test` keystore password, once, at the start. It is kept in a private
  temporary file for the run and deleted when the script ends. The script first checks the
  password opens the keystore and that the keystore's address is `ME` from `contracts/.env`.
  If you keep the password in a file already, run
  `KEYSTORE_PASSWORD_FILE=/path/to/file bash contracts/script/deploy3-all.sh` instead;
- the DEMO preview wallet's private key, twice, at the end (one approval on each chain).
  To skip the preview approvals, run `SKIP_PREVIEW=1 bash contracts/script/deploy3-all.sh`.

## What it does

| Step | What | Chain |
|---|---|---|
| Before | checks the contracts have no uncommitted change, builds, prints balances and the gas price | all |
| A | deploys the engine and funds it with half a REACT | Lasna |
| B | deploys the Base executor | Base Sepolia |
| C | deploys the Unichain executor | Unichain Sepolia |
| D | checks the Base executor's code and settings, then has the engine trust it (can't be undone) | Lasna |
| E | the same for the Unichain executor (can't be undone) | Lasna |
| F | deploys the DEMO NFT | Base Sepolia |
| G | approves the preview wallet's USDC to the new executors | Base and Unichain |

Each new address is saved to `contracts/.env` (`ENGINE3`, `EXECUTOR3_BASE`, `EXECUTOR3_UNI`,
`DEMONFT`) as soon as it exists.

## If it stops

Each check is read up to three times, five seconds apart, before the script stops, because
a public RPC can answer from a block before the write it just confirmed. A check that only
matched on a later read says so in the output. If it still stops, fix the reason it printed,
then run the same command again. A step whose address is already
in `contracts/.env`, or whose trust is already on chain, is skipped rather than sent twice,
and its checks still run. If an engine transaction sits unmined, the Lasna gas price went up:
the script sends at the current price plus a tenth, and a rerun reads the price again.

## Afterwards

Tell Claude it finished. The repository work in "After the steps" of DEPLOY-3.md
(`addresses.json`, the reality-spike record, committing the broadcast files) and switching the
hosted bot and the notifier to the third deployment are done in the repository, not on chain.

Not covered here, as in DEPLOY-3.md: Sourcify verification, cancelling the second
deployment's live rules, the live proofs and withdrawing its engine's lREACT. Your second
deployment rules keep running until you cancel them; create them again in the app to have
them on the third deployment.
