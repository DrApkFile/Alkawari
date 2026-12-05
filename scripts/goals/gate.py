import hashlib
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CLONE = ROOT / "video/.hyperframes/gate-clone"
EVIDENCE = ROOT / "evidence/goals"
stamp = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H-%M-%SZ")
head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
result = {"classification": "clean clone local verification", "startedAt": datetime.now(timezone.utc).isoformat(), "sourceCommit": head, "clone": str(CLONE), "passed": False}
stage = "validate reusable clone"
EVIDENCE.mkdir(parents=True, exist_ok=True)


def status():
    return subprocess.check_output(["git", "status", "--porcelain"], cwd=CLONE, text=True)


with (EVIDENCE / f"gate-{stamp}.log").open("w") as log:
    def run(args):
        log.write(json.dumps({"stage": stage, "command": args}) + "\n")
        log.flush()
        subprocess.run(args, cwd=CLONE, stdout=log, stderr=subprocess.STDOUT, check=True)

    try:
        if status():
            raise RuntimeError("The reusable clone has source changes; it was preserved")
        previous_lock = hashlib.sha256((CLONE / "package-lock.json").read_bytes()).digest()
        stage = "fast-forward clone"
        run(["git", "fetch", "origin"])
        run(["git", "merge", "--ff-only", head])
        if previous_lock != hashlib.sha256((CLONE / "package-lock.json").read_bytes()).digest():
            stage = "install committed dependency lock"
            run(["npm", "ci"])
            result["dependencies"] = "npm ci from the committed lock"
        else:
            result["dependencies"] = "Reused dependencies with an identical committed lock"
        result["statusBeforeGate"] = status()
        if result["statusBeforeGate"]:
            raise RuntimeError("Gate source must start clean")
        stage = "npm run gate"
        print(json.dumps({"stage": stage, "sourceCommit": head}), flush=True)
        run(["npm", "run", "gate"])
        result["statusAfterGate"] = status()
        if result["statusAfterGate"]:
            raise RuntimeError("The gate changed tracked source")
        result["passed"] = True
    except (subprocess.CalledProcessError, RuntimeError) as error:
        result["failedStage"] = stage
        result["exitCode"] = error.returncode if isinstance(error, subprocess.CalledProcessError) else 1
        result["reason"] = str(error)
    finally:
        result["finishedAt"] = datetime.now(timezone.utc).isoformat()
        (EVIDENCE / f"gate-{stamp}.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result))
sys.exit(0 if result["passed"] else 1)
