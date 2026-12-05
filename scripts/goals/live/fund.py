import json
import os
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[3]
OUT = ROOT / "evidence/goals/live-proof"
budget = json.loads((OUT / "funding-preflight.json").read_text())
if not budget["passed"]:
    raise RuntimeError("Funding preflight did not pass")
deployer = budget["deployer"]
pins = {84532: ("base_sepolia", "0x036cbd53842c5426634e7929541ec2318f3dcf7e", 12000000), 1301: ("unichain_sepolia", "0x31d0220469e10c4e71834a79b1f276d740d3768f", 3000000)}
receipts = []


def call(alias, *args):
    return subprocess.check_output(["cast", *map(str, args), "--rpc-url", alias], text=True, cwd=ROOT / "contracts").strip()


def number(alias, *args):
    return int(call(alias, *args).split()[0])


for index, entry in enumerate(budget["transactions"]):
    alias, token, cap = pins[entry["chainId"]]
    if entry["alias"] != alias or int(entry["maxFeePerGasWei"]) != cap:
        raise RuntimeError("Funding network or fee pin mismatch")
    if number(alias, "chain-id") != entry["chainId"] or number(alias, "gas-price") > cap:
        raise RuntimeError("Funding chain or gas price changed")
    log_path = OUT / f"funding-{index}.log"
    if log_path.exists():
        raise RuntimeError("A funding attempt exists; inspect it before resubmitting")
    value = int(entry["valueWei"]) if entry["kind"] == "native" else 0
    maximum = value + int(entry["gasLimit"]) * cap + int(entry["l1FeeBufferWei"])
    if number(alias, "balance", deployer) - maximum < 2000000000000000:
        raise RuntimeError("STOP: deployer native reserve would be breached")
    args = ["cast", "send", entry["to"]]
    if entry["kind"] == "native":
        args += ["--value", str(value)]
    else:
        if entry["to"].lower() != token:
            raise RuntimeError("Unexpected funding token")
        if number(alias, "call", token, "balanceOf(address)(uint256)", deployer) - int(entry["amountBaseUnits"]) < 1000000:
            raise RuntimeError("STOP: deployer USDC reserve would be breached")
        args += ["transfer(address,uint256)(bool)", entry["recipient"], entry["amountBaseUnits"]]
    args += ["--rpc-url", alias, "--account", "alkawari-test", "--from", deployer, "--gas-limit", entry["gasLimit"], "--gas-price", str(cap), "--priority-gas-price", "1000000", "--json"]
    print(json.dumps({"fundingIndex": index, "chainId": entry["chainId"], "role": entry["role"], "kind": entry["kind"]}), flush=True)
    child = subprocess.Popen(args, cwd=ROOT / "contracts", stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    output = bytearray()
    if child.stdout is None:
        raise RuntimeError("Missing cast output pipe")
    while chunk := child.stdout.read(1):
        output.extend(chunk)
        if output.endswith(b"Enter keystore password:"):
            print("Enter keystore password:", end="", flush=True)
    result = child.wait()
    text = output.decode(errors="replace")
    for key in ["BASE_SEPOLIA_RPC", "UNICHAIN_SEPOLIA_RPC"]:
        url = os.environ.get(key)
        if url:
            text = text.replace(url, "[RPC_URL_REDACTED]")
    log_path.write_text(text)
    if result:
        raise RuntimeError(f"Funding submission failed with exit {result}; inspect its nonce and log")
    receipt = None
    for offset, character in enumerate(text):
        if character != "{":
            continue
        try:
            candidate, _ = json.JSONDecoder().raw_decode(text[offset:])
            if isinstance(candidate, dict) and "transactionHash" in candidate:
                receipt = candidate
                break
        except json.JSONDecodeError:
            pass
    if receipt is None or int(str(receipt["status"]), 0) != 1:
        raise RuntimeError("Funding receipt missing or unsuccessful; stop before any retry")
    receipts.append({"entry": entry, "receipt": receipt})
    (OUT / "funding-receipts.json").write_text(json.dumps(receipts, indent=2) + "\n")
    print(json.dumps({"funded": index, "hash": receipt["transactionHash"]}), flush=True)
