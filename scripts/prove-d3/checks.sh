#!/usr/bin/env bash

step "Final checks: read only, nothing is sent"
leash_events() { rule_events "$1" "$2" "$3" "$4" "$5" || fail "$6: log read failed"; }
base_done=$(leash_events "$BASE_LOGS" "$EXECUTOR3_BASE" "$EXECUTED" "$LEASH_RULE" "$LEASH_RULE_FROM" "Base rule $LEASH_RULE executions")
uni_done=$(leash_events "$UNI_LOGS" "$EXECUTOR3_UNI" "$EXECUTED" "$CROSS_RULE" "$CROSS_RULE_FROM" "Unichain rule $CROSS_RULE executions")
base_refused=$(leash_events "$BASE_LOGS" "$EXECUTOR3_BASE" "$REFUSED" "$LEASH_RULE" "$LEASH_RULE_FROM" "Base rule $LEASH_RULE refusals")
uni_refused=$(leash_events "$UNI_LOGS" "$EXECUTOR3_UNI" "$REFUSED" "$CROSS_RULE" "$CROSS_RULE_FROM" "Unichain rule $CROSS_RULE refusals")
for pair in "Base_executed:$base_done" "Unichain_executed:$uni_done" "Base_refused:$base_refused" "Unichain_refused:$uni_refused"; do
  note "${pair%%:*}:"
  echo "${pair#*:}" | while read -r key tx block data party; do [ -n "$key" ] && note "     triggerKey $key tx $tx block $(( block )) data $data"; done
done
[ "$(lines_in "$base_done")" -eq 2 ] && [ "$(lines_in "$uni_done")" -eq 2 ] || fail "expected 2 executions per rule, found Base $(lines_in "$base_done"), Unichain $(lines_in "$uni_done")"
[ "$(lines_in "$base_refused")" -eq 1 ] && [ "$(lines_in "$uni_refused")" -eq 1 ] || fail "expected 1 refusal per rule, found Base $(lines_in "$base_refused"), Unichain $(lines_in "$uni_refused")"
note "ok   2 executions and 1 refusal on each chain"
for amount in $(printf '%s\n%s\n' "$base_done" "$uni_done" | awk 'NF { print $4 }'); do
  same "$(word "$amount" 0)" $ONE_USDC || fail "an execution sent $(word "$amount" 0), expected $ONE_USDC"
done
note "ok   every execution sent $ONE_USDC (1 USDC)"
same "$(key_list "$base_done")" "$(key_list "$uni_done")" || fail "the two rules executed on different triggers: Base $(key_list "$base_done"), Unichain $(key_list "$uni_done")"
note "ok   cross-chain: both rules executed on the same two trigger keys: $(key_list "$base_done")"
same "$(key_list "$base_refused")" "$(key_list "$uni_refused")" || fail "the refusals are on different triggers"
note "ok   both refusals are on trigger key $(key_list "$base_refused")"
for refused in "Base:$base_refused" "Unichain:$uni_refused"; do
  set -- ${refused#*:}
  same "$(word "$4" 0)" $REFUSED_DAILY_CAP || fail "${refused%%:*} refusal reason is $(word "$4" 0), expected $REFUSED_DAILY_CAP (DAILY_CAP)"
  note "ok   ${refused%%:*} refusal reason $REFUSED_DAILY_CAP (DAILY_CAP) in $2"
  rpc=$BASE_LOGS; [ "${refused%%:*}" = Unichain ] && rpc=$UNI_LOGS
  moved=$(cast receipt "$2" --rpc-url "$rpc" --json | jq --arg t "$(cast keccak 'Transfer(address,address,uint256)')" '[.logs[] | select(.topics[0] == $t)] | length')
  same "$moved" 0 || fail "${refused%%:*} refusal tx $2 has $moved Transfer logs"
  note "ok   ${refused%%:*} refusal tx moved nothing (no Transfer log)"
done

: > "$LOG_HASHES"
expect "NFT watch: value of the Watched event from $NFT_SENT_TX" $NFT_TOKEN watched_value "$BASE_LOGS" "$EXECUTOR3_BASE" "$NFT_RULE" "$NFT_RULE_FROM" "$NFT_SENT_TX"
sed "s/^/     /" "$LOG_HASHES"; : > "$LOG_HASHES"
expect "approval watch: value of the Watched event from $APPROVAL_ABOVE_SENT_TX" $APPROVAL_ABOVE watched_value "$BASE_LOGS" "$EXECUTOR3_BASE" "$APPROVAL_RULE" "$APPROVAL_RULE_FROM" "$APPROVAL_ABOVE_SENT_TX"
sed "s/^/     /" "$LOG_HASHES"
below_at=$(cast block "$APPROVAL_BELOW_SENT" -f timestamp --rpc-url "$BASE_LOGS")
quiet_left=$(( QUIET_SECONDS - $(date -u +%s) + below_at ))
if [ "$quiet_left" -gt 0 ]; then note "waiting ${quiet_left}s: the 1 USDC approval must not be watched"; sleep "$quiet_left"; fi
expect "approval watch: Watched events from the 1 USDC approval $APPROVAL_BELOW_SENT_TX" none watched_value "$BASE_LOGS" "$EXECUTOR3_BASE" "$APPROVAL_RULE" "$APPROVAL_RULE_FROM" "$APPROVAL_BELOW_SENT_TX"
note "all Watched events of approval rule $APPROVAL_RULE (any approval of at least 2 USDC by the owner raises one):"
rule_events "$BASE_LOGS" "$EXECUTOR3_BASE" "$WATCHED" "$APPROVAL_RULE" "$APPROVAL_RULE_FROM" | while read -r key tx block data party; do
  [ -n "$key" ] && note "     value $(word "$data" 0) spender 0x${party:26} origin 0x${data:66:64} callback $tx block $(( block ))"
done

step "C.5 alert-only refused on chain: an NFT trigger with a send action"
expiry=$(( $(date +%s) + 86400 ))
probe=$(cast call "$EXECUTOR3_BASE" "createRule((uint8,uint256,address,uint256,uint64,uint8,address,address,uint256,uint16,uint256,uint256,uint64,uint32))" \
  "(3,84532,$DEMONFT,0,0,2,$BASE_USDC,$RECIPIENT,$ONE_USDC,0,$ONE_USDC,$((2 * ONE_USDC)),$expiry,0)" --from "$ME" --rpc-url base_sepolia 2>&1 || true)
if echo "$probe" | grep -q "$(cast sig 'AlertOnlyTrigger()')"; then note "ok   the live Base executor reverts AlertOnlyTrigger (simulated call, nothing sent)"; else fail "expected AlertOnlyTrigger, got: $probe"; fi
