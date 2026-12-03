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
    --constructor-args "$encoded" \
    --watch)
}

ENGINE=0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372
ENGINE_ARGS="$(cast abi-encode "$ENGINE_SIG" 0)"
check_args "$BROADCAST/5318007/deployEngine-latest.json" "$ENGINE" '["0"]' "$ENGINE_ARGS"

BASE_EXECUTOR=0x697ee576c5909c06Cf2326924d31a8b0a2273750
BASE_ARGS="$(cast abi-encode "$EXECUTOR_SIG" \
  0x476F44b11F5C942c58f4c8E3d0300E5710743585 \
  0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372 \
  0 \
  "[0x036CbD53842c5426634e7929541eC2318f3dCF7e]" \
  "[(84532,0x036CbD53842c5426634e7929541eC2318f3dCF7e,0x036CbD53842c5426634e7929541eC2318f3dCF7e,6)]")"
check_args "$BROADCAST/84532/deployExecutor-latest.json" "$BASE_EXECUTOR" \
  '["0x476F44b11F5C942c58f4c8E3d0300E5710743585","0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372","0","[0x036CbD53842c5426634e7929541eC2318f3dCF7e]","[(84532, 0x036CbD53842c5426634e7929541eC2318f3dCF7e, 0x036CbD53842c5426634e7929541eC2318f3dCF7e, 6)]"]' \
  "$BASE_ARGS"

UNICHAIN_EXECUTOR=0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a
UNICHAIN_ARGS="$(cast abi-encode "$EXECUTOR_SIG" \
  0x775c9B990ADe401060B78D0e98684eEf8d2466C1 \
  0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372 \
  0 \
  "[0x31d0220469e10c4E71834a79b1f276d740d3768F]" \
  "[(1301,0x31d0220469e10c4E71834a79b1f276d740d3768F,0x31d0220469e10c4E71834a79b1f276d740d3768F,6),(84532,0x036CbD53842c5426634e7929541eC2318f3dCF7e,0x31d0220469e10c4E71834a79b1f276d740d3768F,6)]")"
check_args "$BROADCAST/1301/deployExecutor-latest.json" "$UNICHAIN_EXECUTOR" \
  '["0x775c9B990ADe401060B78D0e98684eEf8d2466C1","0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372","0","[0x31d0220469e10c4E71834a79b1f276d740d3768F]","[(1301, 0x31d0220469e10c4E71834a79b1f276d740d3768F, 0x31d0220469e10c4E71834a79b1f276d740d3768F, 6), (84532, 0x036CbD53842c5426634e7929541eC2318f3dCF7e, 0x31d0220469e10c4E71834a79b1f276d740d3768F, 6)]"]' \
  "$UNICHAIN_ARGS"

verify 5318007 https://lasna-rpc.rnk.dev/ "$ENGINE" src/AlkawariEngine.sol:AlkawariEngine "$ENGINE_ARGS"
verify 84532 https://sepolia.base.org "$BASE_EXECUTOR" src/AlkawariExecutor.sol:AlkawariExecutor "$BASE_ARGS"
verify 1301 https://sepolia.unichain.org "$UNICHAIN_EXECUTOR" src/AlkawariExecutor.sol:AlkawariExecutor "$UNICHAIN_ARGS"
