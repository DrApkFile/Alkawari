#!/usr/bin/env bash
set -euo pipefail

CONTRACTS="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ROOT="$(cd "$CONTRACTS/.." && pwd)"
STAMP="$(date -u +%Y-%m-%dT%H-%M-%SZ)"
OUT="$ROOT/evidence/rigour/dry-run-deployment3-$STAMP.txt"
LASNA_RPC="https://lasna-rpc.rnk.dev/"
ENGINE_FUND_WEI=500000000000000000
EXECUTOR_FUND_WEI=500000000000000
BASE_PROXY=0x476F44b11F5C942c58f4c8E3d0300E5710743585
BASE_USDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e
UNI_PROXY=0x775c9B990ADe401060B78D0e98684eEf8d2466C1
UNI_USDC=0x31d0220469e10c4E71834a79b1f276d740d3768F

cd "$CONTRACTS"
source .env
: "${ME:?ME (the deployer address) must be set in contracts/.env}"
if [[ -n "$(git status --porcelain -- src script foundry.toml)" ]]; then
  echo "refusing: contracts/src, script or foundry.toml has uncommitted changes" >&2
  exit 2
fi
nonce="$(cast nonce "$ME" --rpc-url "$LASNA_RPC")"
engine="$(cast compute-address "$ME" --nonce "$nonce" --rpc-url "$LASNA_RPC" | awk '{print $NF}')"

step() {
  local label="$1"; shift
  echo "=== $label" >> "$OUT"
  echo "command: forge script script/Deploy.s.sol:Deploy $* --sender $ME (no --broadcast)" >> "$OUT"
  forge script script/Deploy.s.sol:Deploy "$@" --sender "$ME" 2>&1 \
    | grep -E 'Chain [0-9]+|Estimated gas price|Estimated total gas used|Estimated amount required|SIMULATION COMPLETE|Error|revert|AlkawariEngine|AlkawariExecutor|DemoNFT|deploy block' >> "$OUT"
  echo >> "$OUT"
}

{
  echo "Deployment 3 dry run $STAMP (simulation only, nothing broadcast)"
  echo "git commit: $(git -C "$ROOT" rev-parse HEAD)"
  echo "forge: $(forge --version | head -1)"
  echo "deployer: $ME; Lasna nonce $nonce, so engine 3 would be $engine"
  echo "funding: engine $ENGINE_FUND_WEI wei lREACT; each executor $EXECUTOR_FUND_WEI wei ETH"
  echo "deployer balances: Lasna $(cast balance "$ME" --rpc-url "$LASNA_RPC" --ether) lREACT, Base Sepolia $(cast balance "$ME" --rpc-url "$BASE_SEPOLIA_RPC" --ether) ETH, Unichain Sepolia $(cast balance "$ME" --rpc-url "$UNICHAIN_SEPOLIA_RPC" --ether) ETH"
  echo
} > "$OUT"
step "Lasna: deployEngine" --sig "deployEngine(uint256)" "$ENGINE_FUND_WEI" --rpc-url "$LASNA_RPC"
step "Base Sepolia: deployExecutor" --sig "deployExecutor(address,address,address,uint8,uint256)" "$BASE_PROXY" "$engine" "$BASE_USDC" 6 "$EXECUTOR_FUND_WEI" --rpc-url "$BASE_SEPOLIA_RPC"
step "Unichain Sepolia: deployExecutor" --sig "deployExecutor(address,address,address,uint8,uint256)" "$UNI_PROXY" "$engine" "$UNI_USDC" 6 "$EXECUTOR_FUND_WEI" --rpc-url "$UNICHAIN_SEPOLIA_RPC"
step "Base Sepolia: deployDemoNft" --sig "deployDemoNft()" --rpc-url "$BASE_SEPOLIA_RPC"
cat "$OUT"
echo "written: ${OUT#"$ROOT/"}"
