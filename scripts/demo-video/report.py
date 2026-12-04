import hashlib
import json
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "evidence/demo-video"
receipts = json.loads((EVIDENCE / "transaction-receipts.json").read_text())
engine = json.loads((EVIDENCE / "engine-events.json").read_text())["events"]
rows = []
for record in receipts:
    receipt = record["receipt"]
    rows.append({"chainId": record["chainId"], "hash": receipt["transactionHash"], "status": receipt["status"], "blockNumber": receipt["blockNumber"], "source": "recording", "explorer": f"https://{'sepolia.basescan.org' if record['chainId'] == 84532 else 'sepolia.uniscan.xyz'}/tx/{receipt['transactionHash']}"})
for record in engine:
    rows.append({"chainId": 5318007, "hash": record["transactionHash"], "event": record["eventName"], "ruleId": record["args"]["ruleId"], "actionChainId": record["args"]["chainId"], "blockNumber": record["blockNumber"], "source": "recording engine read-back", "explorer": f"https://lasna.reactscan.net/tx/{record['transactionHash']}"})
proof = json.loads((ROOT / "evidence/proof.json").read_text())
historical = []
for run in proof["runs"]:
    for line in run["lines"]:
        for tx in line["txs"]:
            historical.append({**tx, "source": "historical proof page", "title": run["title"]})
result = {"generatedAt": datetime.now(timezone.utc).isoformat(), "transactions": rows, "historicalProofPageReferences": historical}
(EVIDENCE / "all-transactions.json").write_text(json.dumps(result, indent=2) + "\n")
lines = ["# Recording transactions", "", "Generated from recorded-wallet receipts and public engine reads. Historical proof-page references are separately labelled in all-transactions.json.", "", "| Chain | Transaction | Result / event |", "|---|---|---|"]
for row in rows:
    label = row.get("event", row.get("status"))
    lines.append(f"| {row['chainId']} | [{row['hash']}]({row['explorer']}) | {label} |")
(EVIDENCE / "TRANSACTIONS.md").write_text("\n".join(lines) + "\n")
sessions = [json.loads(path.read_text()) for path in sorted(EVIDENCE.glob("shots-*.json"))]
known_raw = {Path(session["raw"]).name for session in sessions}
inventory = []
for path in sorted((EVIDENCE / "raw").glob("*.webm")):
    inventory.append({"path": str(path.relative_to(ROOT)), "bytes": path.stat().st_size, "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "hasSessionManifest": path.name in known_raw})
(EVIDENCE / "capture-inventory.json").write_text(json.dumps({"sessions": sessions, "rawFiles": inventory}, indent=2) + "\n")
print(json.dumps({"recordingTransactions": len(rows), "historicalReferences": len(historical), "rawFiles": len(inventory)}))
