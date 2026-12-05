import json
import os
import re
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "evidence/goals"
stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%SZ")
secrets = [value for name, value in os.environ.items() if (name.endswith("_RPC") or "KEY" in name or "TOKEN" in name) and len(value) > 11]
result = {"classification": "local fork; no transactions broadcast", "sourceCommit": subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip(), "trackedSourceDirty": bool(subprocess.check_output(["git", "diff", "--name-only"], cwd=ROOT, text=True).strip()), "runs": []}


def safe(text):
    for value in secrets:
        text = text.replace(value, "[REDACTED]")
    return text


for alias in ["base_sepolia", "unichain_sepolia"]:
    head = subprocess.run(["cast", "block-number", "--rpc-url", alias], cwd=ROOT / "contracts", capture_output=True, text=True)
    if head.returncode != 0 or not re.fullmatch(r"\d+\s*", head.stdout):
        (EVIDENCE / f"fork-{alias}-{stamp}.log").write_text(safe(head.stdout + head.stderr))
        result["runs"].append({"alias": alias, "passed": False, "stage": "read fork head"})
        continue
    block = head.stdout.strip()
    command = ["forge", "test", "--match-contract", "GoalsRealUsdcTest", "--rpc-url", alias, "--fork-block-number", block, "-vv"]
    run = subprocess.run(command, cwd=ROOT / "contracts", capture_output=True, text=True)
    (EVIDENCE / f"fork-{alias}-{stamp}.log").write_text(safe(run.stdout + run.stderr))
    result["runs"].append({"alias": alias, "forkBlock": block, "command": command, "passed": run.returncode == 0, "exitCode": run.returncode})
result["passed"] = all(run["passed"] for run in result["runs"])
(EVIDENCE / f"forks-{stamp}.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result))
sys.exit(0 if result["passed"] else 1)
