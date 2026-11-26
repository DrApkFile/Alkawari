# SPIKE_RUNBOOK (day 1, Foundry only)

Contracts: `contracts/spike/`; steps: `contracts/script/Spike.s.sol` (one function per
step). All compiled clean with solc 0.8.30 against reactive-lib-omni 3ade0dc and
forge-std on 2026-11-26. Not yet deployed. Record every result and tx hash in
`REALITY_SPIKES.md`. `forge script` also writes every tx to `broadcast/`; keep it.

## 0. Project and wallet (Foundry)
```bash
cd contracts
forge install foundry-rs/forge-std Reactive-Network/reactive-lib-omni   # add --no-git if not a git repo
forge build

# testnet-only wallet in an encrypted keystore (no raw key in your shell history)
cast wallet new                                  # prints a fresh address + key, once
cast wallet import alkawari-test --interactive      # paste that key, set a password
export ME=$(cast wallet address --account alkawari-test)
export BASE_SEPOLIA_RPC=https://sepolia.base.org
export UNICHAIN_SEPOLIA_RPC=https://sepolia.unichain.org
export LASNA_RPC=https://lasna-rpc.rnk.dev/
alias run='forge script script/Spike.s.sol --account alkawari-test --sender $ME --broadcast'
```
The public RPC URLs are common defaults; swap in a provider's URL if they rate-limit.

## 1. Funds
The only step Foundry can't do: claim ETH from a web faucet for `$ME`, once per chain:
Base Sepolia (Coinbase CDP or Alchemy), Unichain Sepolia (Alchemy or QuickNode).
Then everything else is `cast`:
```bash
cast balance $ME --ether --rpc-url base_sepolia
cast balance $ME --ether --rpc-url unichain_sepolia
# lREACT: Reactive's faucet contract on Base Sepolia, 1 ETH → 100 lREACT, never > 5 ETH per tx
cast send 0x2afaFD298b23b62760711756088F75B7409f5967 "request(address)" $ME \
  --value 0.05ether --rpc-url base_sepolia --account alkawari-test
sleep 60; cast balance $ME --ether --rpc-url lasna          # expect ~5
```

## S1: full loop (Base Sepolia → Lasna → Base Sepolia)
```bash
run --rpc-url base_sepolia --sig "deployOrigin()"                                   # → ORIGIN
export ORIGIN=0x...
run --rpc-url lasna --sig "deployReactive(uint256,address,uint256)" 84532 $ORIGIN 2000000000000000000   # 2 lREACT → REACTIVE
export REACTIVE=0x...
run --rpc-url base_sepolia --sig "deployCallback(address,address,uint256)" \
  0x476F44b11F5C942c58f4c8E3d0300E5710743585 $REACTIVE 10000000000000000          # 0.01 ETH → CB_BASE
export CB_BASE=0x...
run --rpc-url lasna --sig "setDestination(address,uint256,address)" $REACTIVE 84532 $CB_BASE
run --rpc-url base_sepolia --sig "ping(address)" $ORIGIN
sleep 20; cast call $CB_BASE "lastN()(uint256)" --rpc-url base_sepolia               # expect 1
```
Hashes: origin tx in `broadcast/Spike.s.sol/84532/ping-latest.json`; reactive tx
from `cast logs --address $REACTIVE --rpc-url lasna` (`PingSeen`); callback tx from
`cast logs --address $CB_BASE --rpc-url base_sepolia` (`Pinged`).
If simulation fails on Lasna, add `--skip-simulation` to that one command and record it.

## S2: Unichain Sepolia proxy (docs `0x775c…66C1` vs `0x9299…7FC4` in two READMEs)
```bash
cast code 0x775c9B990ADe401060B78D0e98684eEf8d2466C1 --rpc-url unichain_sepolia | head -c 20; echo
cast code 0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4 --rpc-url unichain_sepolia | head -c 20; echo
run --rpc-url unichain_sepolia --sig "deployCallback(address,address,uint256)" \
  0x775c9B990ADe401060B78D0e98684eEf8d2466C1 $REACTIVE 10000000000000000          # → CB_UNI
export CB_UNI=0x...
run --rpc-url lasna --sig "setDestination(address,uint256,address)" $REACTIVE 1301 $CB_UNI
run --rpc-url base_sepolia --sig "ping(address)" $ORIGIN
sleep 20; cast call $CB_UNI "lastN()(uint256)" --rpc-url unichain_sepolia             # expect 2
```
Nothing within 2 minutes → redeploy with the other proxy, repeat. Exactly one must work; pin it.

## S3: subscribe from inside react()
```bash
run --rpc-url unichain_sepolia --sig "deployOrigin()"                                # → ORIGIN_UNI
export ORIGIN_UNI=0x...
run --rpc-url base_sepolia --sig "arm(address,uint256,uint256,address)" $ORIGIN 1 1301 $ORIGIN_UNI
cast logs --address $REACTIVE --rpc-url lasna "Armed(uint256,uint256,address)"       # note tx + gas used
run --rpc-url unichain_sepolia --sig "ping(address)" $ORIGIN_UNI
sleep 20; cast call $CB_UNI "lastN()(uint256)" --rpc-url unichain_sepolia             # expect 1
```
If the Unichain ping never reaches react(): S3 failed → DECISIONS D2 fallback.

## S4: CRON (Cron100 ≈ 2 min)
```bash
run --rpc-url lasna --sig "subscribeCron(address,uint256)" $REACTIVE \
  0xb49937fb8970e19fd46d48f7e3fb00d659deac0347f79cd7cb542f0fc1503c70
sleep 600; cast logs --address $REACTIVE --rpc-url lasna "CronSeen(uint256,uint256)"
run --rpc-url lasna --sig "unsubscribeCron(address)" $REACTIVE                       # stop billing
```

## S5: refuse-and-return vs revert billing
```bash
PROXY=0x476F44b11F5C942c58f4c8E3d0300E5710743585
run --rpc-url lasna --sig "setDestination(address,uint256,address)" $REACTIVE 84532 $CB_BASE
for MODE in 1 2; do
  cast call $PROXY "debt(address)(uint256)" $CB_BASE --rpc-url base_sepolia
  cast call $PROXY "reserves(address)(uint256)" $CB_BASE --rpc-url base_sepolia
  cast balance $CB_BASE --rpc-url base_sepolia
  run --rpc-url base_sepolia --sig "setMode(address,uint8)" $CB_BASE $MODE
  run --rpc-url base_sepolia --sig "ping(address)" $ORIGIN; sleep 30
done
cast logs --address $CB_BASE --rpc-url base_sepolia "Refused(uint256,bytes32,uint256)"
cast logs --address $PROXY --rpc-url base_sepolia --from-block <block before the loop>  # look for CallbackFailure
```

## S6: fee parameters
`cast call` the fee getters named on https://dev.reactive.network/economy against
0x8888… on Lasna and against each proxy. If a name differs from the docs, record
the real one; don't guess values.

## S7: unsubscribe
```bash
run --rpc-url lasna --sig "disarm(address,uint256,address)" $REACTIVE 1301 $ORIGIN_UNI
run --rpc-url unichain_sepolia --sig "ping(address)" $ORIGIN_UNI
sleep 60; cast logs --address $REACTIVE --rpc-url lasna "PingSeen(uint256,address,uint256,uint256)"  # no new entry
```

## S8–S9: models
`eval/spike-models.ts` (Agent B, day 1): 20 Groq calls with the real plan schema, 5
OpenRouter calls → `evidence/spikes/s8.json`, `s9.json`.

When S1–S4 pass, the engine design in PRD §6 is safe to build.
