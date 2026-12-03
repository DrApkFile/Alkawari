# Third deployment runbook (you run it, from `contracts/`)

Status: **written, not run.** Nothing below has been broadcast. Design: `briefing/DESIGN-watch.md`
section C; scope: D47 and D48 in `DECISIONS.md`; the simulation of the deploy steps is
`evidence/rigour/dry-run-deployment3-2026-12-03T08-22-24Z.txt`.

Every command runs from `contracts/`, with the deployer keystore `alkawari-test` (the one
from `briefing/SPIKE_RUNBOOK.md`). Run one block, read its output, then go on. If a check
prints something other than what it says to expect, stop: nothing after it should run.

The second deployment's variables (`ENGINE`, `EXECUTOR`, `UNI_EXECUTOR`) are never edited. The third
deployment adds new names: `ENGINE3`, `EXECUTOR3_BASE`, `EXECUTOR3_UNI`, `DEMONFT`.

The contracts are frozen: `contracts/src` must have no uncommitted change, so the deployed
bytecode is the committed code that the tests, mutants and invariants ran against.

## Before you start

```bash
cd contracts
source .env
git status --porcelain -- src script foundry.toml    # expect: no output
forge build
cast balance $ME --ether --rpc-url lasna             # dry run read 1.636; the deploy needs about 0.9
cast balance $ME --ether --rpc-url base_sepolia
cast balance $ME --ether --rpc-url unichain_sepolia
cast gas-price --rpc-url lasna                       # read 112000000000 (112 gwei) on 2026-12-03
```

Expected addresses at the deployer's nonces read on the day of the dry run (Lasna nonce `n=11`,
Base Sepolia `n=28`, Unichain Sepolia `n=8`). Any other transaction from the deployer
before a step moves its address; the steps below read the real address from forge's
broadcast file, so a moved address is not an error, only a mismatch to notice.

| Contract | Chain | Expected address |
|---|---|---|
| New engine | Lasna | `0x1222F30d72E3f02393De018B0F918891a7e725CE` |
| New executor | Base Sepolia | `0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487` |
| New executor | Unichain Sepolia | `0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372` |
| DEMO NFT | Base Sepolia | `0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68` |

The new Unichain Sepolia executor gets **the same address as the second deployment's engine on Lasna** (same deployer,
same nonce, two chains). It is harmless, but read the chain before reading the address.

## Step A: the new engine on Lasna

```bash
forge script script/Deploy.s.sol:Deploy --sig "deployEngine(uint256)" 500000000000000000 \
  --rpc-url lasna --account alkawari-test --sender $ME --broadcast --with-gas-price 101gwei
echo "export ENGINE3=$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' broadcast/Deploy.s.sol/5318007/deployEngine-latest.json)" >> .env
source .env && echo "ENGINE3=$ENGINE3"
cast call $ENGINE3 "owner()(address)" --rpc-url lasna            # expect the deployer, 0x2B40…f234
cast call $ENGINE3 "maxExecutors()(uint256)" --rpc-url lasna     # expect 2
cast call $ENGINE3 "executorCount()(uint256)" --rpc-url lasna    # expect 0
cast balance $ENGINE3 --ether --rpc-url lasna                    # expect 0.5
```

If the deploy sits unmined, the network's price is above the fixed price: the `cast gas-price`
line in "Before you start" shows the price it reads now. Raise `--with-gas-price` and run the block again.

## Step B: the new executor on Base Sepolia

```bash
forge script script/Deploy.s.sol:Deploy --sig "deployExecutor(address,address,address,uint8,uint256)" \
  0x476F44b11F5C942c58f4c8E3d0300E5710743585 $ENGINE3 0x036CbD53842c5426634e7929541eC2318f3dCF7e 6 500000000000000 \
  --rpc-url base_sepolia --account alkawari-test --sender $ME --broadcast
echo "export EXECUTOR3_BASE=$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' broadcast/Deploy.s.sol/84532/deployExecutor-latest.json)" >> .env
source .env && echo "EXECUTOR3_BASE=$EXECUTOR3_BASE"
cast balance $EXECUTOR3_BASE --ether --rpc-url base_sepolia     # expect 0.0005
```

## Step C: the new executor on Unichain Sepolia

```bash
forge script script/Deploy.s.sol:Deploy --sig "deployExecutor(address,address,address,uint8,uint256)" \
  0x775c9B990ADe401060B78D0e98684eEf8d2466C1 $ENGINE3 0x31d0220469e10c4E71834a79b1f276d740d3768F 6 500000000000000 \
  --rpc-url unichain_sepolia --account alkawari-test --sender $ME --broadcast
echo "export EXECUTOR3_UNI=$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' broadcast/Deploy.s.sol/1301/deployExecutor-latest.json)" >> .env
source .env && echo "EXECUTOR3_UNI=$EXECUTOR3_UNI"
cast balance $EXECUTOR3_UNI --ether --rpc-url unichain_sepolia  # expect 0.0005
cast call $EXECUTOR3_UNI "triggerEquivalent(uint256,address)(address)" 84532 0x036CbD53842c5426634e7929541eC2318f3dCF7e --rpc-url unichain_sepolia
                                                                 # expect 0x31d0220469e10c4E71834a79b1f276d740d3768F
```

## Step D: trust the new Base Sepolia executor (irreversible)

`addExecutor` cannot be undone, and the new engine accepts only two executors. A wrong executor
here costs one of the two places for good. First check the immutables in the deployed
bytecode: the engine and the callback proxy are baked into it at construction.

```bash
code=$(cast code $EXECUTOR3_BASE --rpc-url base_sepolia)
count() { echo "$code" | grep -o -i "${1#0x}" | wc -l; }
echo "engine 3:       $(count $ENGINE3)"                                    # expect 1 or more (deployment 2: 3)
echo "Base proxy:     $(count 0x476F44b11F5C942c58f4c8E3d0300E5710743585)"  # expect 1 or more (deployment 2: 5)
echo "engine 2:       $(count 0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372)"  # expect 0
echo "engine 1:       $(count 0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106)"  # expect 0
cast call $EXECUTOR3_BASE "_CALLBACK_SENDER()(address)" --rpc-url base_sepolia   # expect $ENGINE3
cast call $EXECUTOR3_BASE "_SERVICE_PROVIDER()(address)" --rpc-url base_sepolia  # expect 0x476F…3585
```

Only if every line matches:

```bash
forge script script/Deploy.s.sol:Deploy --sig "addExecutor(address,uint256,address)" $ENGINE3 84532 $EXECUTOR3_BASE \
  --rpc-url lasna --account alkawari-test --sender $ME --broadcast --with-gas-price 101gwei
cast call $ENGINE3 "executorCount()(uint256)" --rpc-url lasna    # expect 1
```

## Step E: trust the new Unichain Sepolia executor (irreversible)

```bash
code=$(cast code $EXECUTOR3_UNI --rpc-url unichain_sepolia)
count() { echo "$code" | grep -o -i "${1#0x}" | wc -l; }
echo "engine 3:       $(count $ENGINE3)"                                    # expect 1 or more (deployment 2: 3)
echo "Unichain proxy: $(count 0x775c9B990ADe401060B78D0e98684eEf8d2466C1)"  # expect 1 or more (deployment 2: 5)
echo "pre-Omni proxy: $(count 0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4)"  # expect 0
echo "engine 1:       $(count 0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106)"  # expect 0
cast call $EXECUTOR3_UNI "_CALLBACK_SENDER()(address)" --rpc-url unichain_sepolia   # expect $ENGINE3
cast call $EXECUTOR3_UNI "_SERVICE_PROVIDER()(address)" --rpc-url unichain_sepolia  # expect 0x775c…66C1
```

The second deployment's engine address is not checked here, because it is this executor's own address (see the
note above the table). The executor's code does not contain its own address: the second
deployment's Unichain executor contains its own address zero times.

Only if every line matches:

```bash
forge script script/Deploy.s.sol:Deploy --sig "addExecutor(address,uint256,address)" $ENGINE3 1301 $EXECUTOR3_UNI \
  --rpc-url lasna --account alkawari-test --sender $ME --broadcast --with-gas-price 101gwei
cast call $ENGINE3 "executorCount()(uint256)" --rpc-url lasna    # expect 2
```

## Step F: the DEMO NFT on Base Sepolia

```bash
forge script script/Deploy.s.sol:Deploy --sig "deployDemoNft()" \
  --rpc-url base_sepolia --account alkawari-test --sender $ME --broadcast
echo "export DEMONFT=$(jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' broadcast/Deploy.s.sol/84532/deployDemoNft-latest.json)" >> .env
source .env && echo "DEMONFT=$DEMONFT"
cast call $DEMONFT "symbol()(string)" --rpc-url base_sepolia                 # expect "DEMO"
cast call $DEMONFT "ownerOf(uint256)(address)" 1 --rpc-url base_sepolia      # expect the deployer
cast call $DEMONFT "ownerOf(uint256)(address)" 2 --rpc-url base_sepolia      # expect the deployer
cast call $DEMONFT "supportsInterface(bytes4)(bool)" 0x80ac58cd --rpc-url base_sepolia  # expect true
```

## Step G: the DEMO preview wallet's approvals

The DEMO preview wallet `0x3b65c4f93447dFeE916DdAA5273C3757df7B5084` is the wallet the home
page plans for when no wallet is connected. Its whole USDC balance on each chain is approved
to the new executor on that chain. `--interactive` asks for its private key, so the key
stays out of your shell history; use `--account <name>` instead if you imported it.

```bash
PREVIEW=0x3b65c4f93447dFeE916DdAA5273C3757df7B5084
cast call 0x036CbD53842c5426634e7929541eC2318f3dCF7e "balanceOf(address)(uint256)" $PREVIEW --rpc-url base_sepolia      # read 5000000 on 2026-12-03
cast send 0x036CbD53842c5426634e7929541eC2318f3dCF7e "approve(address,uint256)" $EXECUTOR3_BASE 5000000 \
  --rpc-url base_sepolia --interactive
cast call 0x036CbD53842c5426634e7929541eC2318f3dCF7e "allowance(address,address)(uint256)" $PREVIEW $EXECUTOR3_BASE --rpc-url base_sepolia  # expect 5000000

cast call 0x31d0220469e10c4E71834a79b1f276d740d3768F "balanceOf(address)(uint256)" $PREVIEW --rpc-url unichain_sepolia  # read 5000000 on 2026-12-03
cast send 0x31d0220469e10c4E71834a79b1f276d740d3768F "approve(address,uint256)" $EXECUTOR3_UNI 5000000 \
  --rpc-url unichain_sepolia --interactive
cast call 0x31d0220469e10c4E71834a79b1f276d740d3768F "allowance(address,address)(uint256)" $PREVIEW $EXECUTOR3_UNI --rpc-url unichain_sepolia  # expect 5000000
```

If the balance read differs from the amount in the `approve` line, approve the amount it read instead.

## After the steps

Send back the four addresses and the transaction hashes printed by forge (they are also in
the broadcast files below). Then, in the repository, not on chain:

- `contracts/addresses.json`: the third deployment at the top level with `"abi": "v3"`; the
  second moves into `retired` (DESIGN-watch section `C.4`).
- Record every transaction in `briefing/REALITY_SPIKES.md` under a "Third deployment"
  heading, with the immutables counts from steps D and E.
- Commit the broadcast files by name:
  `broadcast/Deploy.s.sol/5318007/deployEngine-latest.json`,
  `broadcast/Deploy.s.sol/5318007/addExecutor-latest.json`,
  `broadcast/Deploy.s.sol/84532/deployExecutor-latest.json`,
  `broadcast/Deploy.s.sol/84532/deployDemoNft-latest.json`,
  `broadcast/Deploy.s.sol/1301/deployExecutor-latest.json`, and the new `run-*.json` beside
  them. The `*-latest.json` files of the second deployment are overwritten on disk; git keeps them.
  The `dry-run/` folders are forge's simulations and stay uncommitted.
- `contracts/.env` is not committed.

Not in this runbook, and not run: Sourcify verification (`scripts/verify.sh` still names
the second deployment's contracts), cancelling its live rules (DESIGN-watch `C.6`), the live
proofs (`C.5`) and withdrawing its engine's lREACT.
