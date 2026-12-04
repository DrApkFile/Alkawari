#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS="$ROOT/contracts"
source "$ROOT/scripts/prove-d3/lib.sh"
source "$ROOT/scripts/prove-d3/rules.sh"
cd "$CONTRACTS"
source .env
STATE="$CONTRACTS/.prove-d3.env"
touch "$STATE"
source "$STATE"

STAMP=$(date -u +%Y-%m-%dT%H-%M-%SZ)
EVIDENCE="$ROOT/evidence/prove-d3-$STAMP.log"
exec > >(tee -a "$EVIDENCE") 2>&1

source "$ROOT/scripts/prove-d3/config.sh"
LOG_HASHES=$(mktemp)
PASSWORDS=$(mktemp -d)
trap 'rm -rf "$PASSWORDS" "$LOG_HASHES"' EXIT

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
  logs=$BASE_LOGS; [ "$1" = unichain_sepolia ] && logs=$UNI_LOGS
  probe=$(cast call "$2" "cancelRule(uint256)" "$3" --from "$ME" --rpc-url "$1" 2>&1 || true)
  probe="$probe $(cast call "$2" "cancelRule(uint256)" "$3" --from "$ME" --rpc-url "$logs" 2>&1 || true)"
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

step "Deployment 3 rules"
SEND_SPEC="0=$ME 1=1 2=2 4=false 10=$RECIPIENT 12=$ONE_USDC 13=$ONE_USDC 14=$((2 * ONE_USDC)) 17=84532 18=$BASE_USDC 19=0"
create LEASH_RULE "Base send-fixed rule (1 USDC a run, 2 a day)" base_sepolia "$BASE_LOGS" 84532 "$EXECUTOR3_BASE" "$BASE_BLOCK" \
  "$SEND_SPEC 7=$BASE_USDC" \
  "createSendFixedRule(address,address,address,uint256,uint256,uint256)" "$EXECUTOR3_BASE" $BASE_USDC $RECIPIENT $ONE_USDC $ONE_USDC $((2 * ONE_USDC))
create CROSS_RULE "Unichain cross-chain rule (Base payment, Unichain USDC)" unichain_sepolia "$UNI_LOGS" 1301 "$EXECUTOR3_UNI" "$UNI_BLOCK" \
  "$SEND_SPEC 7=$UNI_USDC" \
  "createCrossChainSendFixedRule(address,address,uint256,uint256,uint256)" "$EXECUTOR3_UNI" $RECIPIENT $ONE_USDC $ONE_USDC $((2 * ONE_USDC))
create NFT_RULE "Base DEMO NFT watch" base_sepolia "$BASE_LOGS" 84532 "$EXECUTOR3_BASE" "$BASE_BLOCK" \
  "0=$ME 1=3 2=3 4=false 17=84532 18=$DEMONFT" \
  "createNftWatchRule(address,address)" "$EXECUTOR3_BASE" "$DEMONFT"
create APPROVAL_RULE "Base USDC approval watch (at least 2 USDC)" base_sepolia "$BASE_LOGS" 84532 "$EXECUTOR3_BASE" "$BASE_BLOCK" \
  "0=$ME 1=4 2=3 4=false 17=84532 18=$BASE_USDC 19=$APPROVAL_MIN" \
  "createApprovalWatchRule(address,address,uint256)" "$EXECUTOR3_BASE" $BASE_USDC $APPROVAL_MIN

source "$ROOT/scripts/prove-d3/runs.sh"

step "Done"
note "Rules: /rule/3/84532/$LEASH_RULE, /rule/3/1301/$CROSS_RULE, /rule/3/84532/$NFT_RULE, /rule/3/84532/$APPROVAL_RULE"
note "Every check passed. Evidence: evidence/prove-d3-$STAMP.log. Tell Claude it finished."
