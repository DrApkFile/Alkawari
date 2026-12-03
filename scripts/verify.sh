#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS="$ROOT/contracts"
BROADCAST="$CONTRACTS/broadcast/Deploy.s.sol"
EXECUTOR_SIG="constructor(address,address,uint8,address[],(uint256,address,address,uint8)[])"
ENGINE_SIG="constructor(uint8)"

check_args() {
  local file="$1" address="$2" expected_json="$3" encoded="$4"
  local tx
  tx="$(jq -c --arg a "${address,,}" '.transactions[] | select(.transactionType=="CREATE" and (.contractAddress|ascii_downcase)==$a)' "$file")"
  if [[ -z "$tx" ]]; then echo "no CREATE of $address in $file" >&2; exit 1; fi
  if [[ "$(jq -c '.arguments' <<<"$tx")" != "$expected_json" ]]; then
    echo "constructor arguments for $address differ from $file" >&2; exit 1
  fi
  local input
  input="$(jq -r '.transaction.input' <<<"$tx")"
  if [[ "${input,,}" != *"${encoded#0x}" ]]; then
    echo "encoded arguments for $address are not the tail of the creation input in $file" >&2; exit 1
  fi
}

verify() {
  local chain="$1" rpc="$2" address="$3" contract="$4" encoded="$5"
  echo "== $contract at $address on chain $chain"
  (cd "$CONTRACTS" && forge verify-contract "$address" "$contract" \
    --verifier sourcify \
    --chain-id "$chain" \
    --rpc-url "$rpc" \
    --compiler-version 0.8.30 \
    --num-of-optimizations 200 \
    ${encoded:+--constructor-args "$encoded"} \
    --watch)
}

ENGINE=0x1222F30d72E3f02393De018B0F918891a7e725CE
BASE_EXECUTOR=0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487
UNICHAIN_EXECUTOR=0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372
DEMO_NFT=0x2CB6B1687C2520B0b7F94604B9BC76D4c1Dacc68
BASE_PROXY=0x476F44b11F5C942c58f4c8E3d0300E5710743585
UNICHAIN_PROXY=0x775c9B990ADe401060B78D0e98684eEf8d2466C1
BASE_USDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e
UNICHAIN_USDC=0x31d0220469e10c4E71834a79b1f276d740d3768F

ENGINE_ARGS="$(cast abi-encode "$ENGINE_SIG" 0)"
check_args "$BROADCAST/5318007/deployEngine-latest.json" "$ENGINE" '["0"]' "$ENGINE_ARGS"

BASE_ARGS="$(cast abi-encode "$EXECUTOR_SIG" \
  "$BASE_PROXY" "$ENGINE" 0 "[$BASE_USDC]" "[(84532,$BASE_USDC,$BASE_USDC,6)]")"
check_args "$BROADCAST/84532/deployExecutor-latest.json" "$BASE_EXECUTOR" \
  "[\"$BASE_PROXY\",\"$ENGINE\",\"0\",\"[$BASE_USDC]\",\"[(84532, $BASE_USDC, $BASE_USDC, 6)]\"]" \
  "$BASE_ARGS"

UNICHAIN_ARGS="$(cast abi-encode "$EXECUTOR_SIG" \
  "$UNICHAIN_PROXY" "$ENGINE" 0 "[$UNICHAIN_USDC]" \
  "[(1301,$UNICHAIN_USDC,$UNICHAIN_USDC,6),(84532,$BASE_USDC,$UNICHAIN_USDC,6)]")"
check_args "$BROADCAST/1301/deployExecutor-latest.json" "$UNICHAIN_EXECUTOR" \
  "[\"$UNICHAIN_PROXY\",\"$ENGINE\",\"0\",\"[$UNICHAIN_USDC]\",\"[(1301, $UNICHAIN_USDC, $UNICHAIN_USDC, 6), (84532, $BASE_USDC, $UNICHAIN_USDC, 6)]\"]" \
  "$UNICHAIN_ARGS"

check_args "$BROADCAST/84532/deployDemoNft-latest.json" "$DEMO_NFT" "null" ""

[[ "${CHECK_ONLY:-}" == 1 ]] && { echo "constructor arguments match the broadcast files"; exit 0; }

verify 5318007 https://lasna-rpc.rnk.dev/ "$ENGINE" src/AlkawariEngine.sol:AlkawariEngine "$ENGINE_ARGS"
verify 84532 https://sepolia.base.org "$BASE_EXECUTOR" src/AlkawariExecutor.sol:AlkawariExecutor "$BASE_ARGS"
verify 1301 https://sepolia.unichain.org "$UNICHAIN_EXECUTOR" src/AlkawariExecutor.sol:AlkawariExecutor "$UNICHAIN_ARGS"
verify 84532 https://sepolia.base.org "$DEMO_NFT" src/demo/DemoNFT.sol:DemoNFT ""
