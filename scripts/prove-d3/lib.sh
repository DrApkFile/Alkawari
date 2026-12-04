#!/usr/bin/env bash

READ_TRIES=3
READ_WAIT_SECONDS=5
POLL_SECONDS=10
RESULT_TIMEOUT_SECONDS=420
QUIET_SECONDS=120
RULE_VIEW="getRule(uint256)((address,uint8,uint8,bool,bool,uint16,uint32,address,uint64,uint32,address,uint64,uint256,uint256,uint256,uint256,bytes32,uint256,address,uint256,uint64,uint64,uint64))"
RULE_CREATED="RuleCreated(uint256 indexed,address indexed,uint8,uint256,address,uint256,uint256,uint256,uint64,uint64,uint64)"

source "$(dirname "${BASH_SOURCE[0]}")/watch.sh"

step() { printf '\n==== %s ====\n' "$1"; }
note() { printf '%s %s\n' "$(date -u +%H:%M:%SZ)" "$*"; }
fail() { printf '\nSTOPPED: %s\nRerun the script: finished steps are found on chain and skipped.\n' "$1"; exit 1; }
lower() { echo "$1" | tr '[:upper:]' '[:lower:]'; }
first_word() { "$@" | cut -d' ' -f1; }
uint_topic() { cast to-uint256 "$1"; }
at_least() { [[ "$1" =~ ^[0-9]+$ ]] && [ "$1" -ge "$2" ]; }
same() { [ "$(lower "$1")" = "$(lower "$2")" ]; }

read_until() {
  local test=$1 label=$2 want=$3; shift 3
  local got="" try
  for try in $(seq 1 $READ_TRIES); do
    got=$("$@" 2>&1) || got="read failed: $got"
    if "$test" "$got" "$want"; then
      note "ok   $label = $got"
      [ "$try" -gt 1 ] && note "     (matched on read $try of $READ_TRIES: the RPC was behind the write)"
      READ_VALUE=$got
      return 0
    fi
    [ "$try" -lt $READ_TRIES ] && { note "wait $label read $got, expected $want; reading again in ${READ_WAIT_SECONDS}s in case the RPC is behind the write"; sleep $READ_WAIT_SECONDS; }
  done
  fail "$label is $got, expected $want, on all $READ_TRIES reads ${READ_WAIT_SECONDS}s apart"
}
expect() { local label=$1 want=$2; shift 2; read_until same "$label" "$want" "$@"; }
expect_min() { local label=$1 want=$2; shift 2; read_until at_least "$label" "$want" "$@"; }

save() { echo "export $1=$2" >> "$STATE"; export "$1=$2"; note "saved $1=$2 to $STATE"; }

tx_line() {
  local label=$1 rpc=$2 hash=$3
  local receipt="" status block try
  for try in $(seq 1 $READ_TRIES); do
    receipt=$(cast receipt "$hash" --rpc-url "$rpc" --json 2>/dev/null) && [ -n "$receipt" ] && break
    note "wait receipt of $hash not served yet (read $try of $READ_TRIES)"; sleep $READ_WAIT_SECONDS; receipt=""
  done
  [ -n "$receipt" ] || fail "$label: no receipt for $hash after $READ_TRIES reads; check it in an explorer before rerunning"
  status=$(echo "$receipt" | jq -r '.status')
  block=$(( $(echo "$receipt" | jq -r '.blockNumber') ))
  [ "$status" = "0x1" ] || fail "$label: tx $hash has status $status"
  note "ok   $label: status 1, block $block"
  LAST_BLOCK=$block
}

send() {
  local label=$1 signer=$2 rpc=$3; shift 3
  local hash
  hash=$(cast send "$@" --rpc-url "$rpc" --account "$signer" --password-file "$PASSWORDS/$signer" --async) || fail "$label: cast send failed before a tx was sent"
  note "TX   $label | $hash | sent on $rpc"
  LAST_TX=$hash
  tx_line "$label" "$rpc" "$hash"
}

send_once() {
  local key=$1 label=$2 signer=$3 rpc=$4; shift 4
  local tx_key="${key}_TX" hash
  if [ -n "${!key:-}" ]; then note "ok   $label: done earlier (${!tx_key:-tx not saved}, block ${!key})"; return 0; fi
  if [ -n "${!tx_key:-}" ]; then
    note "TX   $label | ${!tx_key} | sent by an earlier run, checking its receipt"
    tx_line "$label" "$rpc" "${!tx_key}"
  else
    hash=$(cast send "$@" --rpc-url "$rpc" --account "$signer" --password-file "$PASSWORDS/$signer" --async) || fail "$label: cast send failed before a tx was sent"
    note "TX   $label | $hash | sent on $rpc"
    save "$tx_key" "$hash"
    tx_line "$label" "$rpc" "$hash"
  fi
  save "$key" "$LAST_BLOCK"
}

rule_fields() {
  cast call "$1" "$RULE_VIEW" "$2" --rpc-url "$3" | sed -E 's/ \[[^]]*\]//g; s/^\(//; s/\)$//; s/, /|/g'
}

rule_matches() {
  local fields=$1 spec=$2 pair index value actual
  for pair in $spec; do
    index=${pair%%=*}; value=${pair#*=}
    actual=$(echo "$fields" | cut -d'|' -f$((index + 1)))
    same "$actual" "$value" || return 1
  done
}

find_rule() {
  local executor=$1 rpc=$2 spec=$3 count id
  count=$(first_word cast call "$executor" "ruleCount()(uint256)" --rpc-url "$rpc") || return 1
  for (( id = count; id >= 1; id-- )); do
    rule_matches "$(rule_fields "$executor" "$id" "$rpc")" "$spec" && { echo "$id"; return 0; }
  done
  echo 0
}

created_tx() {
  local executor=$1 logs=$2 from=$3 id=$4 head start end out
  head=$(cast block-number --rpc-url "$logs")
  for (( start = from; start <= head; start += LOG_RANGE )); do
    end=$(( start + LOG_RANGE - 1 )); [ "$end" -gt "$head" ] && end=$head
    out=$(cast logs --address "$executor" "$RULE_CREATED" "$(uint_topic "$id")" "$ME" --from-block "$start" --to-block "$end" --rpc-url "$logs" --json 2>/dev/null) || return 1
    if echo "$out" | jq -e 'type == "array" and length > 0' >/dev/null; then
      echo "$out" | jq -r '.[0] | "\(.transactionHash) \(.blockNumber)"'; return 0
    fi
  done
  return 1
}

rule_events() {
  local rpc=$1 executor=$2 sig=$3 rule=$4 from=$5 head out start end
  head=$(cast block-number --rpc-url "$rpc") || return 1
  for (( start = from; start <= head; start += LOG_RANGE )); do
    end=$(( start + LOG_RANGE - 1 )); [ "$end" -gt "$head" ] && end=$head
    out=$(cast logs --address "$executor" "$sig" "$(uint_topic "$rule")" --from-block "$start" --to-block "$end" --rpc-url "$rpc" --json 2>/dev/null) || return 1
    echo "$out" | jq -e 'type == "array"' >/dev/null || return 1
    echo "$out" | jq -r '.[] | "\(.topics[2]) \(.transactionHash) \(.blockNumber) \(.data) \(.topics[3] // "-")"'
  done
}

word() { cast to-dec "0x${1:$(( 2 + $2 * 64 )):64}"; }
lines_in() { if [ -z "$1" ]; then echo 0; else echo "$1" | wc -l | tr -d ' '; fi; }
key_list() { echo "$1" | awk 'NF { print $1 }' | sort | tr '\n' ' '; }

count_logs() {
  local rpc=$1 address=$2 sig=$3 from=$4; shift 4
  local head out total=0 start=$from end
  head=$(cast block-number --rpc-url "$rpc") || return 1
  while [ "$start" -le "$head" ]; do
    end=$(( start + LOG_RANGE - 1 )); [ "$end" -gt "$head" ] && end=$head
    out=$(cast logs --address "$address" "$sig" "$@" --from-block "$start" --to-block "$end" --rpc-url "$rpc" --json 2>/dev/null) || return 1
    echo "$out" | jq -e 'type == "array"' >/dev/null || return 1
    total=$(( total + $(echo "$out" | jq length) ))
    echo "$out" | jq -r '.[] | "LOG  \(.transactionHash) block \(.blockNumber)"' >> "$LOG_HASHES"
    start=$(( end + 1 ))
  done
  echo "$total"
}

wait_logs() {
  local label=$1 want=$2 rpc=$3 address=$4 sig=$5 from=$6; shift 6
  local waited=0 got
  while [ $waited -le $RESULT_TIMEOUT_SECONDS ]; do
    : > "$LOG_HASHES"
    got=$(count_logs "$rpc" "$address" "$sig" "$from" "$@") || got=-1
    if [ "$got" -ge "$want" ]; then
      note "ok   $label: $got after ${waited}s"
      sed "s/^/     /" "$LOG_HASHES"
      return 0
    fi
    sleep $POLL_SECONDS; waited=$(( waited + POLL_SECONDS ))
  done
  fail "$label: found $got, expected $want within ${RESULT_TIMEOUT_SECONDS}s"
}
