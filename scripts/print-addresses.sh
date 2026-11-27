#!/usr/bin/env bash
set -euo pipefail
file="$(dirname "$0")/../contracts/addresses.json"
jq -r '
  to_entries[] |
  "\(.value.name) (\(.key))",
  (.value | del(.name) | to_entries[] | "  \(.key): \(.value // "—")")
' "$file"
