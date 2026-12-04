#!/usr/bin/env bash

watched_value() {
  local rpc=$1 executor=$2 rule=$3 from=$4 origin=$5 events matches
  events=$(rule_events "$rpc" "$executor" "$WATCHED" "$rule" "$from") || { echo "log read failed"; return 1; }
  matches=$(echo "$events" | awk -v o="$(lower "${origin#0x}")" 'NF && tolower(substr($4, 67, 64)) == o')
  [ -n "$matches" ] || { echo none; return 0; }
  [ "$(lines_in "$matches")" -eq 1 ] || { echo "$(lines_in "$matches") events"; return 0; }
  set -- $matches
  echo "LOG  callback $2 block $(( $3 )) counterparty 0x${5:26} origin $origin" >> "$LOG_HASHES"
  word "$4" 0
}

wait_watch() {
  local label=$1 want=$2 rpc=$3 executor=$4 rule=$5 from=$6 origin=$7 waited=0 got
  while [ $waited -le $RESULT_TIMEOUT_SECONDS ]; do
    : > "$LOG_HASHES"
    got=$(watched_value "$rpc" "$executor" "$rule" "$from" "$origin") || got="log read failed"
    if [ "$got" != none ] && [ "$got" != "log read failed" ]; then
      same "$got" "$want" || fail "$label: the Watched event of $origin has value $got, expected $want"
      note "ok   $label: value $got after ${waited}s"
      sed "s/^/     /" "$LOG_HASHES"
      return 0
    fi
    sleep $POLL_SECONDS; waited=$(( waited + POLL_SECONDS ))
  done
  fail "$label: no Watched event from $origin within ${RESULT_TIMEOUT_SECONDS}s"
}
