#!/usr/bin/env bash
set -euo pipefail

CONTRACTS="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$CONTRACTS/.." && pwd)"
LIST="$CONTRACTS/script/mutants.txt"
FILES=(src/ExecutorChecks.sol src/ExecutorRuleBook.sol src/AlkawariExecutor.sol src/ExecutorConfig.sol src/AlkawariEngine.sol src/EngineRuleSet.sol src/EngineRefs.sol src/EngineWatch.sol)
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
OUT_DIR="$ROOT/evidence/rigour"
OUT="$OUT_DIR/mutants-$STAMP.txt"
WORK="$(mktemp -d)"
ONLY="${1:-}"

cd "$CONTRACTS"
if [[ -n "$(git status --porcelain -- src test script foundry.toml)" ]]; then
  echo "refusing: contracts/src, test, script or foundry.toml has uncommitted changes; the evidence must name the commit it ran" >&2
  exit 2
fi
for file in "${FILES[@]}"; do cp "$file" "$WORK/$(basename "$file")"; done

restore() {
  local file
  for file in "${FILES[@]}"; do cp "$WORK/$(basename "$file")" "$file"; done
}
trap 'restore; rm -rf "$WORK"' EXIT

apply_mutant() {
  python3 -I - "$1" "$2" "$3" <<'PY'
import sys
path, old, new = sys.argv[1], sys.argv[2], sys.argv[3]
unescape = lambda text: text.replace("\\|", "|").replace("\\n", "\n")
old, new = unescape(old), unescape(new)
source = open(path).read()
count = source.count(old)
if count != 1:
    print(f"pattern found {count} times, expected exactly once", file=sys.stderr)
    sys.exit(3)
open(path, "w").write(source.replace(old, new, 1))
PY
}

mkdir -p "$OUT_DIR"
{
  echo "Mutation run $STAMP"
  echo "git commit: $(git -C "$ROOT" rev-parse HEAD)"
  echo "contracts/src, test, script and foundry.toml clean at that commit: yes (checked before the run)"
  echo "forge: $(forge --version | head -1)"
  echo "command per mutant: forge test (whole suite, default profile; --fail-fast is not used: forge 1.10.0 exited 0 with 0 failures after cancelling suites on a failure)"
  echo "a mutant is KILLED when forge test fails, SURVIVED when it passes, STILLBORN when it does not compile"
  echo "selection: ${ONLY:-all mutants} (an ID or an extended regex matched against the whole ID)"
  echo
} > "$OUT"

tests_run() {
  grep -E '^Ran [0-9]+ test suites' "$1" | sed -E 's/.*\(([0-9]+) total tests\).*/\1/'
}

forge build >/dev/null
forge test >"$WORK/baseline.log" 2>&1 || { echo "baseline forge test fails; not running mutants" | tee -a "$OUT" >&2; exit 4; }
baseline_tests="$(tests_run "$WORK/baseline.log")"
echo "baseline: forge test passes, $baseline_tests tests" >> "$OUT"

total=0; killed=0; survived=0; stillborn=0
survivors=()
while IFS= read -r line; do
  [[ -z "$line" ]] && continue
  id="${line%%|||*}"; rest="${line#*|||}"
  file="${rest%%|||*}"; rest="${rest#*|||}"
  old="${rest%%|||*}"; rest="${rest#*|||}"
  new="${rest%%|||*}"; description="${rest#*|||}"
  if [[ -n "$ONLY" && ! "$id" =~ ^($ONLY)$ ]]; then continue; fi
  restore
  if ! apply_mutant "$file" "$old" "$new" 2>>"$OUT"; then
    echo "$id NOT APPLIED ($file): $description" | tee -a "$OUT"
    exit 5
  fi
  total=$((total + 1))
  if ! forge build >/dev/null 2>&1; then
    stillborn=$((stillborn + 1))
    echo "$id STILLBORN ($file): $description" | tee -a "$OUT"
    continue
  fi
  if forge test >"$WORK/test.log" 2>&1; then
    ran="$(tests_run "$WORK/test.log")"
    if [[ "$ran" != "$baseline_tests" ]]; then
      echo "$id INCOMPLETE ($file): forge test passed but ran ${ran:-?} of $baseline_tests tests; stopping" | tee -a "$OUT"
      exit 6
    fi
    survived=$((survived + 1))
    survivors+=("$id")
    echo "$id SURVIVED ($file): $description" | tee -a "$OUT"
  else
    killed=$((killed + 1))
    first="$(grep -m1 -E '^\[FAIL' "$WORK/test.log" | cut -c1-160 || true)"
    echo "$id KILLED ($file): $description | first failure: ${first:-see forge output}" | tee -a "$OUT"
  fi
done < "$LIST"
restore

compiled=$((total - stillborn))
{
  echo
  echo "score: $killed killed out of $compiled compiled mutants ($total applied, $stillborn stillborn)"
  echo "survivors: ${survivors[*]:-none}"
} | tee -a "$OUT"
echo "written: ${OUT#"$ROOT/"}"
