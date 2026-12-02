#!/usr/bin/env bash
set -euo pipefail

CONTRACTS="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$CONTRACTS/.." && pwd)"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
OUT_DIR="$ROOT/evidence/rigour"
OUT="$OUT_DIR/invariants-$STAMP.txt"
PROFILE="${1:-deep}"

cd "$CONTRACTS"
if [[ -n "$(git status --porcelain -- src test script foundry.toml)" ]]; then
  echo "refusing: contracts/src, test, script or foundry.toml has uncommitted changes; the evidence must name the commit it ran" >&2
  exit 2
fi
mkdir -p "$OUT_DIR"
{
  echo "Invariant run $STAMP"
  echo "git commit: $(git -C "$ROOT" rev-parse HEAD)"
  echo "forge: $(forge --version | head -1)"
  echo "command: FOUNDRY_PROFILE=$PROFILE forge test --match-path 'test/invariant/*' -vv"
  echo
} > "$OUT"
status=0
FOUNDRY_PROFILE="$PROFILE" forge test --match-path 'test/invariant/*' -vv 2>&1 | grep -v -E '^(Warning|warning|note|help)|^ +(-->|\||= )|^$' >> "$OUT" || status=$?
grep -E 'invariants \(runs|^\[(PASS|FAIL)|Suite result' "$OUT"
echo "written: ${OUT#"$ROOT/"}"
exit "$status"
