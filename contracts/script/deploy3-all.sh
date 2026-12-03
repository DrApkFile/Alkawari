#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")/.."
source .env

BASE_PROXY=0x476F44b11F5C942c58f4c8E3d0300E5710743585
UNI_PROXY=0x775c9B990ADe401060B78D0e98684eEf8d2466C1
BASE_USDC=0x036CbD53842c5426634e7929541eC2318f3dCF7e
UNI_USDC=0x31d0220469e10c4E71834a79b1f276d740d3768F
ENGINE1=0x7A34bC2F99B460D7929420Fa9f47a02ce0B43106
ENGINE2=0xb7a3E0ef4c003E6780e08c5a302A7568Bf52e372
PRE_OMNI_PROXY=0x9299472A6399Fd1027ebF067571Eb3e3D7837FC4
PREVIEW=0x3b65c4f93447dFeE916DdAA5273C3757df7B5084
ENGINE_FUND=500000000000000000
EXECUTOR_FUND=500000000000000
MIN_LASNA_GWEI=101

step() { printf '\n==== %s ====\n' "$1"; }
fail() { printf '\nSTOPPED: %s\nNothing after this point was sent.\n' "$1"; exit 1; }
lower() { echo "$1" | tr '[:upper:]' '[:lower:]'; }
READ_TRIES=3
READ_WAIT_SECONDS=5
matches() {
  local mode=$1 got=$2 want=$3
  if [ "$mode" = min ]; then [[ "$got" =~ ^[0-9]+$ ]] && [ "$got" -ge "$want" ]; else [ "$(lower "$got")" = "$(lower "$want")" ]; fi
}
check() {
  local mode=$1 label=$2 want=$3; shift 3
  local got="" try
  for try in $(seq 1 $READ_TRIES); do
    got=$("$@" 2>&1) || got="read failed: $got"
    if matches "$mode" "$got" "$want"; then
      if [ "$mode" = min ]; then echo "ok   $label = $got (at least $want)"; else echo "ok   $label = $got"; fi
      [ "$try" -gt 1 ] && echo "     (matched on read $try of $READ_TRIES: the RPC was serving a block from before the write)"
      return 0
    fi
    if [ "$try" -lt $READ_TRIES ]; then
      echo "wait $label read $got, expected $want; read $try of $READ_TRIES, reading again in ${READ_WAIT_SECONDS}s in case the RPC is behind the write"
      sleep $READ_WAIT_SECONDS
    fi
  done
  fail "$label is $got, expected $want, on all $READ_TRIES reads ${READ_WAIT_SECONDS}s apart"
}
expect() { local label=$1 want=$2; shift 2; check eq "$label" "$want" "$@"; }
expect_min() { local label=$1 min=$2; shift 2; check min "$label" "$min" "$@"; }
first_word() { "$@" | cut -d' ' -f1; }
created() { jq -r '.transactions[] | select(.transactionType=="CREATE") | .contractAddress' "$1"; }
save() { echo "export $1=$2" >> .env; export "$1=$2"; echo "saved $1=$2 to contracts/.env"; }
code_count() {
  local code
  code=$(cast code "$1" --rpc-url "$2") || return 1
  { echo "$code" | grep -o -i "${3#0x}" || true; } | wc -l | tr -d ' '
}

step "Before you start"
command -v jq >/dev/null || fail "jq is not installed"
[ -z "$(git status --porcelain -- src script/Deploy.s.sol script/DeployWatches.sol foundry.toml)" ] || fail "contracts/src, Deploy.s.sol or foundry.toml has uncommitted changes"
forge build
echo "deployer: $ME"
echo "Lasna balance:    $(cast balance "$ME" --ether --rpc-url lasna) (the deploy needs about 0.9)"
echo "Base balance:     $(cast balance "$ME" --ether --rpc-url base_sepolia)"
echo "Unichain balance: $(cast balance "$ME" --ether --rpc-url unichain_sepolia)"
now_gwei=$(( $(cast gas-price --rpc-url lasna) / 1000000000 + 1 ))
LASNA_GWEI=$(( now_gwei * 11 / 10 > MIN_LASNA_GWEI ? now_gwei * 11 / 10 : MIN_LASNA_GWEI ))
echo "Lasna gas price now ${now_gwei} gwei; sending at ${LASNA_GWEI} gwei"

if [ -n "${KEYSTORE_PASSWORD_FILE:-}" ]; then
  [ -r "$KEYSTORE_PASSWORD_FILE" ] || fail "KEYSTORE_PASSWORD_FILE $KEYSTORE_PASSWORD_FILE cannot be read"
  PASSWORD_FILE=$KEYSTORE_PASSWORD_FILE
else
  PASSWORD_FILE=$(mktemp)
  chmod 600 "$PASSWORD_FILE"
  trap 'rm -f "$PASSWORD_FILE"' EXIT
  read -rsp "Password for the alkawari-test keystore (asked once): " typed; echo
  printf '%s' "$typed" > "$PASSWORD_FILE"
  unset typed
fi
unset ETH_PASSWORD
cast wallet address --account alkawari-test --password-file "$PASSWORD_FILE" >/dev/null 2>&1 || fail "the alkawari-test keystore did not open with that password"
expect "keystore address" "$ME" cast wallet address --account alkawari-test --password-file "$PASSWORD_FILE"
SIGNER=(--account alkawari-test --password-file "$PASSWORD_FILE" --sender "$ME" --broadcast)
LASNA=(--rpc-url lasna "${SIGNER[@]}" --with-gas-price "${LASNA_GWEI}gwei")
BASE=(--rpc-url base_sepolia "${SIGNER[@]}")
UNI=(--rpc-url unichain_sepolia "${SIGNER[@]}")

step "A: the new engine on Lasna"
if [ -n "${ENGINE3:-}" ]; then echo "ENGINE3 already in .env ($ENGINE3), skipping the deploy"; else
  forge script script/Deploy.s.sol:Deploy --sig "deployEngine(uint256)" $ENGINE_FUND "${LASNA[@]}"
  save ENGINE3 "$(created broadcast/Deploy.s.sol/5318007/deployEngine-latest.json)"
fi
expect "engine owner" "$ME" cast call "$ENGINE3" "owner()(address)" --rpc-url lasna
expect "engine maxExecutors" 2 cast call "$ENGINE3" "maxExecutors()(uint256)" --rpc-url lasna
expect "engine balance (wei)" $ENGINE_FUND cast balance "$ENGINE3" --rpc-url lasna

step "B: the new executor on Base Sepolia"
if [ -n "${EXECUTOR3_BASE:-}" ]; then echo "EXECUTOR3_BASE already in .env ($EXECUTOR3_BASE), skipping the deploy"; else
  forge script script/Deploy.s.sol:Deploy --sig "deployExecutor(address,address,address,uint8,uint256)" \
    $BASE_PROXY "$ENGINE3" $BASE_USDC 6 $EXECUTOR_FUND "${BASE[@]}"
  save EXECUTOR3_BASE "$(created broadcast/Deploy.s.sol/84532/deployExecutor-latest.json)"
fi
expect "Base executor balance (wei)" $EXECUTOR_FUND cast balance "$EXECUTOR3_BASE" --rpc-url base_sepolia

step "C: the new executor on Unichain Sepolia"
if [ -n "${EXECUTOR3_UNI:-}" ]; then echo "EXECUTOR3_UNI already in .env ($EXECUTOR3_UNI), skipping the deploy"; else
  forge script script/Deploy.s.sol:Deploy --sig "deployExecutor(address,address,address,uint8,uint256)" \
    $UNI_PROXY "$ENGINE3" $UNI_USDC 6 $EXECUTOR_FUND "${UNI[@]}"
  save EXECUTOR3_UNI "$(created broadcast/Deploy.s.sol/1301/deployExecutor-latest.json)"
fi
expect "Unichain executor balance (wei)" $EXECUTOR_FUND cast balance "$EXECUTOR3_UNI" --rpc-url unichain_sepolia
expect "Unichain triggerEquivalent(Base USDC)" $UNI_USDC cast call "$EXECUTOR3_UNI" "triggerEquivalent(uint256,address)(address)" 84532 $BASE_USDC --rpc-url unichain_sepolia

trusted() { cast call "$ENGINE3" "executorCount()(uint256)" --rpc-url lasna; }

step "D: trust the new Base Sepolia executor (irreversible)"
expect_min "engine 3 in Base executor code" 1 code_count "$EXECUTOR3_BASE" base_sepolia "$ENGINE3"
expect_min "Base proxy in Base executor code" 1 code_count "$EXECUTOR3_BASE" base_sepolia $BASE_PROXY
expect "engine 2 in Base executor code" 0 code_count "$EXECUTOR3_BASE" base_sepolia $ENGINE2
expect "engine 1 in Base executor code" 0 code_count "$EXECUTOR3_BASE" base_sepolia $ENGINE1
expect "Base executor callback sender" "$ENGINE3" cast call "$EXECUTOR3_BASE" "_CALLBACK_SENDER()(address)" --rpc-url base_sepolia
expect "Base executor service provider" $BASE_PROXY cast call "$EXECUTOR3_BASE" "_SERVICE_PROVIDER()(address)" --rpc-url base_sepolia
if [ "$(trusted)" -ge 1 ]; then echo "engine already trusts one executor, skipping addExecutor for Base"; else
  forge script script/Deploy.s.sol:Deploy --sig "addExecutor(address,uint256,address)" "$ENGINE3" 84532 "$EXECUTOR3_BASE" "${LASNA[@]}"
fi
expect "engine executorCount" 1 trusted

step "E: trust the new Unichain Sepolia executor (irreversible)"
expect_min "engine 3 in Unichain executor code" 1 code_count "$EXECUTOR3_UNI" unichain_sepolia "$ENGINE3"
expect_min "Unichain proxy in Unichain executor code" 1 code_count "$EXECUTOR3_UNI" unichain_sepolia $UNI_PROXY
expect "pre-Omni proxy in Unichain executor code" 0 code_count "$EXECUTOR3_UNI" unichain_sepolia $PRE_OMNI_PROXY
expect "engine 1 in Unichain executor code" 0 code_count "$EXECUTOR3_UNI" unichain_sepolia $ENGINE1
expect "Unichain executor callback sender" "$ENGINE3" cast call "$EXECUTOR3_UNI" "_CALLBACK_SENDER()(address)" --rpc-url unichain_sepolia
expect "Unichain executor service provider" $UNI_PROXY cast call "$EXECUTOR3_UNI" "_SERVICE_PROVIDER()(address)" --rpc-url unichain_sepolia
if [ "$(trusted)" -ge 2 ]; then echo "engine already trusts two executors, skipping addExecutor for Unichain"; else
  forge script script/Deploy.s.sol:Deploy --sig "addExecutor(address,uint256,address)" "$ENGINE3" 1301 "$EXECUTOR3_UNI" "${LASNA[@]}"
fi
expect "engine executorCount" 2 trusted

step "F: the DEMO NFT on Base Sepolia"
if [ -n "${DEMONFT:-}" ]; then echo "DEMONFT already in .env ($DEMONFT), skipping the deploy"; else
  forge script script/Deploy.s.sol:Deploy --sig "deployDemoNft()" "${BASE[@]}"
  save DEMONFT "$(created broadcast/Deploy.s.sol/84532/deployDemoNft-latest.json)"
fi
expect "DEMO symbol" '"DEMO"' cast call "$DEMONFT" "symbol()(string)" --rpc-url base_sepolia
expect "DEMO token 1 owner" "$ME" cast call "$DEMONFT" "ownerOf(uint256)(address)" 1 --rpc-url base_sepolia
expect "DEMO token 2 owner" "$ME" cast call "$DEMONFT" "ownerOf(uint256)(address)" 2 --rpc-url base_sepolia
expect "DEMO supports ERC-721" true cast call "$DEMONFT" "supportsInterface(bytes4)(bool)" 0x80ac58cd --rpc-url base_sepolia

step "G: the DEMO preview wallet's approvals"
approve() {
  local rpc=$1 token=$2 executor=$3
  local balance allowance
  balance=$(cast call "$token" "balanceOf(address)(uint256)" $PREVIEW --rpc-url "$rpc" | cut -d' ' -f1)
  allowance=$(cast call "$token" "allowance(address,address)(uint256)" $PREVIEW "$executor" --rpc-url "$rpc" | cut -d' ' -f1)
  if [ "$allowance" = "$balance" ]; then echo "ok   preview allowance on $rpc already $allowance"; return; fi
  echo "Approving the preview wallet's $balance USDC units on $rpc; paste the preview wallet's private key:"
  cast send "$token" "approve(address,uint256)" "$executor" "$balance" --rpc-url "$rpc" --interactive
  expect "preview allowance on $rpc" "$balance" first_word cast call "$token" "allowance(address,address)(uint256)" $PREVIEW "$executor" --rpc-url "$rpc"
}
if [ "${SKIP_PREVIEW:-}" = "1" ]; then echo "SKIP_PREVIEW=1: skipped"; else
  approve base_sepolia $BASE_USDC "$EXECUTOR3_BASE"
  approve unichain_sepolia $UNI_USDC "$EXECUTOR3_UNI"
fi

step "Done"
echo "ENGINE3=$ENGINE3"
echo "EXECUTOR3_BASE=$EXECUTOR3_BASE"
echo "EXECUTOR3_UNI=$EXECUTOR3_UNI"
echo "DEMONFT=$DEMONFT"
echo "Every check passed. Tell Claude it is done; the broadcast files hold the transaction hashes."
