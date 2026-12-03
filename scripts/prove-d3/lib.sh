#!/usr/bin/env bash

READ_TRIES=3
READ_WAIT_SECONDS=5
POLL_SECONDS=10
RESULT_TIMEOUT_SECONDS=420
QUIET_SECONDS=120

step() { printf '\n==== %s ====\n' "$1"; }
note() { printf '%s %s\n' "$(date -u +%H:%M:%SZ)" "$*"; }
fail() { printf '\nSTOPPED: %s\nNothing after this point was sent. Rerun the script: finished steps are skipped.\n' "$1"; exit 1; }
lower() { echo "$1" | tr '[:upper:]' '[:lower:]'; }
first_word() { "$@" | cut -d' ' -f1; }
uint_topic() { cast to-uint256 "$1"; }

expect() {
  local label=$1 want=$2; shift 2
  local got="" try
  for try in $(seq 1 $READ_TRIES); do
    got=$("$@" 2>&1) || got="read failed: $got"
    if [ "$(lower "$got")" = "$(lower "$want")" ]; then
      note "ok   $label = $got"
      [ "$try" -gt 1 ] && note "     (matched on read $try of $READ_TRIES: the RPC was behind the write)"
      return 0
    fi
    [ "$try" -lt $READ_TRIES ] && { note "wait $label read $got, expected $want; reading again in ${READ_WAIT_SECONDS}s"; sleep $READ_WAIT_SECONDS; }
  done
  fail "$label is $got, expected $want, on all $READ_TRIES reads ${READ_WAIT_SECONDS}s apart"
}

save() { echo "export $1=$2" >> "$STATE"; export "$1=$2"; note "saved $1=$2 to $STATE"; }

send() {
  local label=$1 signer=$2 rpc=$3; shift 3
  local out hash status block
  out=$(cast send "$@" --rpc-url "$rpc" --account "$signer" --password-file "$PASSWORDS/$signer" --json) || fail "$label: cast send failed"
  hash=$(echo "$out" | jq -r '.transactionHash')
  status=$(echo "$out" | jq -r '.status')
  block=$(( $(echo "$out" | jq -r '.blockNumber') ))
  [ "$status" = "0x1" ] || fail "$label: tx $hash has status $status"
  note "TX   $label | $hash | block $block | status 1"
  LAST_BLOCK=$block
}

forge_rule() {
  local label=$1 rpc=$2 sig=$3; shift 3
  local before after
  before=$(first_word cast call "$EXECUTOR" "ruleCount()(uint256)" --rpc-url "$rpc")
  (cd "$CONTRACTS" && forge script script/Deploy.s.sol:Deploy --sig "$sig" "$@" \
    --rpc-url "$rpc" --account alkawari-test --password-file "$PASSWORDS/alkawari-test" --sender "$ME" --broadcast) >/dev/null \
    || fail "$label: forge script failed"
  after=$(first_word cast call "$EXECUTOR" "ruleCount()(uint256)" --rpc-url "$rpc")
  [ "$after" -eq $((before + 1)) ] || fail "$label: ruleCount went from $before to $after"
  local file
  file=$(ls -t "$CONTRACTS"/broadcast/Deploy.s.sol/"$(cast chain-id --rpc-url "$rpc")"/run-*.json | head -1)
  note "TX   $label | $(jq -r '.receipts[-1].transactionHash' "$file") | block $(( $(jq -r '.receipts[-1].blockNumber' "$file") )) | status $(jq -r '.receipts[-1].status' "$file") | rule $after | $(basename "$file")"
  RULE_ID=$after
}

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
  : > "$LOG_HASHES"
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
