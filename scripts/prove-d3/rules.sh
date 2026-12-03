#!/usr/bin/env bash

newest_run() { ls -t "$CONTRACTS"/broadcast/Deploy.s.sol/"$1"/run-*.json 2>/dev/null | head -1; }

rule_on_chain() {
  local executor=$1 spec=$2 rpc logs id
  shift 2
  for rpc in "$@"; do
    id=$(find_rule "$executor" "$rpc" "$spec") || continue
    [ "$id" -gt 0 ] && { echo "$id"; return 0; }
  done
  echo 0
}

adopt() {
  local key=$1 label=$2 executor=$3 logs=$4 from=$5 id=$6
  local found hash block
  found=$(created_tx "$executor" "$logs" "$from" "$id") || fail "$label: rule $id is on chain but its RuleCreated log was not found"
  hash=${found% *}; block=$(( ${found#* } ))
  note "ok   $label: rule $id on chain, created by the owner in $hash (block $block)"
  save "${key}_TX" "$hash"
  save "${key}_FROM" "$block"
  save "$key" "$id"
}

create() {
  local key=$1 label=$2 rpc=$3 logs=$4 chain=$5 executor=$6 deployed=$7 spec=$8 sig=$9; shift 9
  local id before marker run hash
  if [ -n "${!key:-}" ]; then
    rule_matches "$(rule_fields "$executor" "${!key}" "$logs")" "$spec" || fail "$label: saved rule ${!key} does not match on chain; remove $key from $STATE"
    note "ok   $label: rule ${!key} (saved, matches on chain)"
  else
    id=$(rule_on_chain "$executor" "$spec" "$rpc" "$logs")
    if [ "$id" -gt 0 ]; then
      adopt "$key" "$label" "$executor" "$logs" "$deployed" "$id"
    else
      before=$(first_word cast call "$executor" "ruleCount()(uint256)" --rpc-url "$rpc")
      marker=$(newest_run "$chain")
      (cd "$CONTRACTS" && forge script script/Deploy.s.sol:Deploy --sig "$sig" "$@" --rpc-url "$rpc" \
        --account alkawari-test --password-file "$PASSWORDS/alkawari-test" --sender "$ME" --broadcast) >/dev/null || note "warn $label: forge script exited non-zero; checking the chain"
      run=$(newest_run "$chain")
      [ -n "$run" ] && [ "$run" != "$marker" ] || fail "$label: forge wrote no broadcast file, so nothing was sent"
      hash=$(jq -r '.transactions[-1].hash // empty' "$run")
      [ -n "$hash" ] || fail "$label: $(basename "$run") holds no tx hash"
      note "TX   $label | $hash | $(basename "$run")"
      tx_line "$label" "$rpc" "$hash"
      expect_min "$label: ruleCount" $((before + 1)) first_word cast call "$executor" "ruleCount()(uint256)" --rpc-url "$rpc"
      read_until at_least "$label: the new rule found by its fields" 1 rule_on_chain "$executor" "$spec" "$rpc" "$logs"
      save "${key}_TX" "$hash"
      save "${key}_FROM" "$LAST_BLOCK"
      save "$key" "$READ_VALUE"
    fi
  fi
  wait_logs "engine 3 registered $label" 1 "$LASNA_LOGS" "$ENGINE3" "$REGISTERED" "$ENGINE3_BLOCK" "$(uint_topic "$chain")" "$executor" "$(uint_topic "${!key}")"
}
