#!/usr/bin/env bash

results() {
  local want_executed=$1 want_refused=$2
  wait_logs "Base rule $LEASH_RULE executed" "$want_executed" "$BASE_LOGS" "$EXECUTOR3_BASE" "$EXECUTED" "$LEASH_RULE_FROM" "$(uint_topic "$LEASH_RULE")"
  wait_logs "Unichain rule $CROSS_RULE executed" "$want_executed" "$UNI_LOGS" "$EXECUTOR3_UNI" "$EXECUTED" "$CROSS_RULE_FROM" "$(uint_topic "$CROSS_RULE")"
  if [ "$want_refused" -gt 0 ]; then
    wait_logs "Base rule $LEASH_RULE refused" "$want_refused" "$BASE_LOGS" "$EXECUTOR3_BASE" "$REFUSED" "$LEASH_RULE_FROM" "$(uint_topic "$LEASH_RULE")"
    wait_logs "Unichain rule $CROSS_RULE refused" "$want_refused" "$UNI_LOGS" "$EXECUTOR3_UNI" "$REFUSED" "$CROSS_RULE_FROM" "$(uint_topic "$CROSS_RULE")"
  fi
}

step "C.5 leash and cross-chain runs: the payer sends 0.5 USDC three times"
for i in 1 2 3; do
  key="PAYMENT_$i"
  if [ -z "${!key:-}" ]; then
    send "payment $i: payer sends 0.5 USDC to the owner on Base" alkawari-payer base_sepolia $BASE_USDC "transfer(address,uint256)" "$ME" $PAYMENT
    save "$key" "$LAST_BLOCK"
  else
    note "ok   payment $i already sent (block ${!key})"
  fi
  if [ "$i" -lt 3 ]; then results "$i" 0; else results 2 1; fi
done
expect "Base rule refusal reason (8 = DAILY_CAP)" $REFUSED_DAILY_CAP \
  bash -c "cast logs --address $EXECUTOR3_BASE '$REFUSED' $(uint_topic "$LEASH_RULE") --from-block $LEASH_RULE_FROM --rpc-url $BASE_LOGS --json | jq -r '.[0].data' | cast to-dec"
expect "Unichain rule refusal reason (8 = DAILY_CAP)" $REFUSED_DAILY_CAP \
  bash -c "cast logs --address $EXECUTOR3_UNI '$REFUSED' $(uint_topic "$CROSS_RULE") --from-block $CROSS_RULE_FROM --rpc-url $UNI_LOGS --json | jq -r '.[0].data' | cast to-dec"

step "C.5 NFT alert: the owner sends DEMO #$NFT_TOKEN to the payer"
if [ -z "${NFT_SENT:-}" ]; then
  send "owner transfers DEMO #$NFT_TOKEN to the payer" alkawari-test base_sepolia "$DEMONFT" "transferFrom(address,address,uint256)" "$ME" "$PAYER" $NFT_TOKEN
  save NFT_SENT "$LAST_BLOCK"
fi
wait_logs "Base rule $NFT_RULE watched the NFT leaving" 1 "$BASE_LOGS" "$EXECUTOR3_BASE" "$WATCHED" "$NFT_RULE_FROM" "$(uint_topic "$NFT_RULE")"

step "C.5 approval alert: 3 USDC (above the 2 USDC threshold), then 1 USDC (below it)"
if [ -z "${APPROVAL_ABOVE_SENT:-}" ]; then
  send "owner approves the payer for 3 USDC" alkawari-test base_sepolia $BASE_USDC "approve(address,uint256)" "$PAYER" $APPROVAL_ABOVE
  save APPROVAL_ABOVE_SENT "$LAST_BLOCK"
fi
wait_logs "Base rule $APPROVAL_RULE watched the 3 USDC approval" 1 "$BASE_LOGS" "$EXECUTOR3_BASE" "$WATCHED" "$APPROVAL_RULE_FROM" "$(uint_topic "$APPROVAL_RULE")"
if [ -z "${APPROVAL_BELOW_SENT:-}" ]; then
  send "owner approves the payer for 1 USDC" alkawari-test base_sepolia $BASE_USDC "approve(address,uint256)" "$PAYER" $APPROVAL_BELOW
  save APPROVAL_BELOW_SENT "$LAST_BLOCK"
fi
note "waiting ${QUIET_SECONDS}s: the 1 USDC approval must not be watched"
sleep $QUIET_SECONDS
: > "$LOG_HASHES"
expect "Watched events for rule $APPROVAL_RULE (still only the 3 USDC one)" 1 \
  count_logs "$BASE_LOGS" "$EXECUTOR3_BASE" "$WATCHED" "$APPROVAL_RULE_FROM" "$(uint_topic "$APPROVAL_RULE")"

step "C.5 alert-only refused on chain: an NFT trigger with a send action"
expiry=$(( $(date +%s) + 86400 ))
probe=$(cast call "$EXECUTOR3_BASE" "createRule((uint8,uint256,address,uint256,uint64,uint8,address,address,uint256,uint16,uint256,uint256,uint64,uint32))" \
  "(3,84532,$DEMONFT,0,0,2,$BASE_USDC,$RECIPIENT,$ONE_USDC,0,$ONE_USDC,$((2 * ONE_USDC)),$expiry,0)" --from "$ME" --rpc-url base_sepolia 2>&1 || true)
if echo "$probe" | grep -q "$(cast sig 'AlertOnlyTrigger()')"; then note "ok   the live Base executor reverts AlertOnlyTrigger (simulated call, nothing sent)"; else fail "expected AlertOnlyTrigger, got: $probe"; fi
