#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
CONTRACTS="$ROOT/contracts"
source "$ROOT/scripts/prove-d3/lib.sh"
cd "$CONTRACTS"
source .env
STATE="$CONTRACTS/.prove-d3.env"
[ -f "$STATE" ] || { echo "no $STATE: run scripts/prove-d3.sh first"; exit 1; }
source "$STATE"
source "$ROOT/scripts/prove-d3/config.sh"
LOG_HASHES=$(mktemp)
trap 'rm -f "$LOG_HASHES"' EXIT
cast() { [ "$1" = send ] && fail "prove-d3-check.sh never sends"; command cast "$@"; }

STAMP=$(date -u +%Y-%m-%dT%H-%M-%SZ)
EVIDENCE="$ROOT/evidence/prove-d3-check-$STAMP.log"
exec > >(tee -a "$EVIDENCE") 2>&1

step "Deployment 3 proofs, read only (evidence: evidence/prove-d3-check-$STAMP.log, git $(git -C "$ROOT" rev-parse --short HEAD))"
for name in LEASH_RULE CROSS_RULE NFT_RULE APPROVAL_RULE PAYMENT_1_TX PAYMENT_2_TX PAYMENT_3_TX NFT_SENT_TX APPROVAL_ABOVE_SENT_TX APPROVAL_BELOW_SENT_TX; do
  [ -n "${!name:-}" ] || fail "$name is not in $STATE"
  note "     $name=${!name}"
done
for i in 1 2 3; do tx_line "payment $i" base_sepolia "$(eval echo "\$PAYMENT_${i}_TX")"; done
tx_line "NFT transfer" base_sepolia "$NFT_SENT_TX"
tx_line "3 USDC approval" base_sepolia "$APPROVAL_ABOVE_SENT_TX"
tx_line "1 USDC approval" base_sepolia "$APPROVAL_BELOW_SENT_TX"
source "$ROOT/scripts/prove-d3/checks.sh"

step "Done"
note "Every check passed. Evidence: evidence/prove-d3-check-$STAMP.log"
