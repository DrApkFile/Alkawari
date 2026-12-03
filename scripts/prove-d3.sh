#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS="$ROOT/contracts"
source "$ROOT/scripts/prove-d3/lib.sh"
cd "$CONTRACTS"
source .env
STATE="$CONTRACTS/.prove-d3.env"
touch "$STATE"
source "$STATE"

STAMP=$(date -u +%Y-%m-%dT%H-%M-%SZ)
EVIDENCE="$ROOT/evidence/prove-d3-$STAMP.log"
exec > >(tee -a "$EVIDENCE") 2>&1

BASE_USDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e
UNI_USDC=0x31d0220469e10c4E71834a79b1f276d740d3768F
RECIPIENT=0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b
D2_BASE_EXECUTOR=0x697ee576c5909c06Cf2326924d31a8b0a2273750
D2_UNI_EXECUTOR=0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a
BASE_LOGS=https://base-sepolia-rpc.publicnode.com
UNI_LOGS=https://unichain-sepolia-rpc.publicnode.com
LASNA_LOGS=https://lasna-rpc.rnk.dev/
LOG_RANGE=1000
ONE_USDC=1000000
PAYMENT=500000
APPROVAL_MIN=2000000
APPROVAL_ABOVE=3000000
APPROVAL_BELOW=1000000
EXECUTOR_ALLOWANCE=5000000
REFUSED_DAILY_CAP=8
NFT_TOKEN=1
SECONDS_BEFORE_MIDNIGHT=1800
LOG_HASHES=$(mktemp)
PASSWORDS=$(mktemp -d)
trap 'rm -rf "$PASSWORDS" "$LOG_HASHES"' EXIT
REGISTERED="RuleRegistered(uint256 indexed,address indexed,uint256 indexed,uint256)"
EXECUTED="RuleExecuted(uint256 indexed,bytes32 indexed,uint256)"
REFUSED="RuleRefused(uint256 indexed,bytes32 indexed,uint8)"
WATCHED="Watched(uint256 indexed,bytes32 indexed,address indexed,uint256,bytes32)"

step "Before you start (evidence: evidence/prove-d3-$STAMP.log)"
for name in ENGINE3 EXECUTOR3_BASE EXECUTOR3_UNI DEMONFT ME PAYER; do [ -n "${!name:-}" ] || fail "$name is not in contracts/.env"; done
left=$(( 86400 - $(date -u +%s) % 86400 ))
[ $left -gt $SECONDS_BEFORE_MIDNIGHT ] || fail "the UTC day ends in ${left}s; the daily-cap run needs all three payments on one UTC day"
for signer in alkawari-test alkawari-payer; do
  read -rsp "Password for the $signer keystore: " typed; echo
  printf '%s' "$typed" > "$PASSWORDS/$signer"; unset typed
done
expect "owner keystore address" "$ME" cast wallet address --account alkawari-test --password-file "$PASSWORDS/alkawari-test"
expect "payer keystore address" "$PAYER" cast wallet address --account alkawari-payer --password-file "$PASSWORDS/alkawari-payer"
note "owner Base USDC $(first_word cast call $BASE_USDC 'balanceOf(address)(uint256)' "$ME" --rpc-url base_sepolia), Unichain USDC $(first_word cast call $UNI_USDC 'balanceOf(address)(uint256)' "$ME" --rpc-url unichain_sepolia); payer Base USDC $(first_word cast call $BASE_USDC 'balanceOf(address)(uint256)' "$PAYER" --rpc-url base_sepolia)"

step "C.6: cancel deployment 2's live rules, so proof payments don't run them"
for target in "base_sepolia $D2_BASE_EXECUTOR 1" "unichain_sepolia $D2_UNI_EXECUTOR 1"; do
  set -- $target
  probe=$(cast call "$2" "cancelRule(uint256)" "$3" --from "$ME" --rpc-url "$1" 2>&1 || true)
  if echo "$probe" | grep -q "$(cast sig 'RuleIsCancelled()')"; then note "ok   deployment 2 rule $3 on $1 is already cancelled"; continue; fi
  send "cancel deployment 2 rule $3 on $1" alkawari-test "$1" "$2" "cancelRule(uint256)" "$3"
done

step "Owner approvals to the deployment 3 executors (before the approval watch exists)"
for target in "base_sepolia $BASE_USDC $EXECUTOR3_BASE" "unichain_sepolia $UNI_USDC $EXECUTOR3_UNI"; do
  set -- $target
  have=$(first_word cast call "$2" "allowance(address,address)(uint256)" "$ME" "$3" --rpc-url "$1")
  if [ "$have" -ge $EXECUTOR_ALLOWANCE ]; then note "ok   owner allowance on $1 already $have"; continue; fi
  send "owner approves $EXECUTOR_ALLOWANCE to the $1 executor" alkawari-test "$1" "$2" "approve(address,uint256)" "$3" $EXECUTOR_ALLOWANCE
  expect "owner allowance on $1" $EXECUTOR_ALLOWANCE first_word cast call "$2" "allowance(address,address)(uint256)" "$ME" "$3" --rpc-url "$1"
done

create() {
  local key=$1 label=$2 rpc=$3 chain=$4 executor=$5 sig=$6; shift 6
  [ -n "${!key:-}" ] && { note "ok   $label already created: rule ${!key}"; return; }
  local lasna_from chain_from
  lasna_from=$(cast block-number --rpc-url "$LASNA_LOGS")
  chain_from=$(cast block-number --rpc-url "$rpc")
  EXECUTOR=$executor forge_rule "$label" "$rpc" "$sig" "$@"
  wait_logs "engine 3 registered $label" 1 "$LASNA_LOGS" "$ENGINE3" "$REGISTERED" "$lasna_from" "$(uint_topic "$chain")" "$executor" "$(uint_topic "$RULE_ID")"
  save "${key}_FROM" "$chain_from"
  save "$key" "$RULE_ID"
}

step "Deployment 3 rules"
create LEASH_RULE "Base send-fixed rule (1 USDC a run, 2 a day)" base_sepolia 84532 "$EXECUTOR3_BASE" \
  "createSendFixedRule(address,address,address,uint256,uint256,uint256)" "$EXECUTOR3_BASE" $BASE_USDC $RECIPIENT $ONE_USDC $ONE_USDC $((2 * ONE_USDC))
create CROSS_RULE "Unichain cross-chain rule (Base payment, Unichain USDC)" unichain_sepolia 1301 "$EXECUTOR3_UNI" \
  "createCrossChainSendFixedRule(address,address,uint256,uint256,uint256)" "$EXECUTOR3_UNI" $RECIPIENT $ONE_USDC $ONE_USDC $((2 * ONE_USDC))
create NFT_RULE "Base DEMO NFT watch" base_sepolia 84532 "$EXECUTOR3_BASE" \
  "createNftWatchRule(address,address)" "$EXECUTOR3_BASE" "$DEMONFT"
create APPROVAL_RULE "Base USDC approval watch (at least 2 USDC)" base_sepolia 84532 "$EXECUTOR3_BASE" \
  "createApprovalWatchRule(address,address,uint256)" "$EXECUTOR3_BASE" $BASE_USDC $APPROVAL_MIN

source "$ROOT/scripts/prove-d3/runs.sh"

step "Done"
note "Rules: /rule/3/84532/$LEASH_RULE, /rule/3/1301/$CROSS_RULE, /rule/3/84532/$NFT_RULE, /rule/3/84532/$APPROVAL_RULE"
note "Every check passed. Evidence: evidence/prove-d3-$STAMP.log. Tell Claude it finished."
