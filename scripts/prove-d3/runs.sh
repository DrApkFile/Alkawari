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
  send_once "PAYMENT_$i" "payment $i: payer sends 0.5 USDC to the owner on Base" alkawari-payer base_sepolia $BASE_USDC "transfer(address,uint256)" "$ME" $PAYMENT
  if [ "$i" -lt 3 ]; then results "$i" 0; else results 2 1; fi
done

step "C.5 NFT alert: the owner sends DEMO #$NFT_TOKEN to the payer"
send_once NFT_SENT "owner transfers DEMO #$NFT_TOKEN to the payer" alkawari-test base_sepolia "$DEMONFT" "transferFrom(address,address,uint256)" "$ME" "$PAYER" $NFT_TOKEN
wait_watch "Base rule $NFT_RULE watched the NFT transfer $NFT_SENT_TX (token ID)" $NFT_TOKEN "$BASE_LOGS" "$EXECUTOR3_BASE" "$NFT_RULE" "$NFT_RULE_FROM" "$NFT_SENT_TX"

step "C.5 approval alert: 3 USDC (above the 2 USDC threshold), then 1 USDC (below it)"
send_once APPROVAL_ABOVE_SENT "owner approves the payer for 3 USDC" alkawari-test base_sepolia $BASE_USDC "approve(address,uint256)" "$PAYER" $APPROVAL_ABOVE
wait_watch "Base rule $APPROVAL_RULE watched the 3 USDC approval $APPROVAL_ABOVE_SENT_TX" $APPROVAL_ABOVE "$BASE_LOGS" "$EXECUTOR3_BASE" "$APPROVAL_RULE" "$APPROVAL_RULE_FROM" "$APPROVAL_ABOVE_SENT_TX"
send_once APPROVAL_BELOW_SENT "owner approves the payer for 1 USDC" alkawari-test base_sepolia $BASE_USDC "approve(address,uint256)" "$PAYER" $APPROVAL_BELOW

source "$ROOT/scripts/prove-d3/checks.sh"
