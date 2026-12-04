import json
import os
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "evidence/demo-video"
CLONE = ROOT / "video/.hyperframes/gate-clone"
if CLONE.exists():
    raise FileExistsError("The gate clone already exists; preserve the previous run before choosing another destination")
head = subprocess.check_output(["git", "rev-parse", "HEAD"], cwd=ROOT, text=True).strip()
started = datetime.now(timezone.utc).isoformat()
stage = "clone"
result = {"startedAt": started, "sourceCommit": head, "clone": str(CLONE), "passed": False}

with (EVIDENCE / "gate-clean-clone.log").open("w") as log:
    def run(args, cwd=ROOT):
        log.write(json.dumps({"stage": stage, "command": args}) + "\n")
        log.flush()
        subprocess.run(args, cwd=cwd, stdout=log, stderr=subprocess.STDOUT, check=True)

    try:
        run(["git", "clone", "--shared", str(ROOT), str(CLONE)])
        stage = "submodules"
        run(["git", "-c", "protocol.file.allow=always", "-c", f"submodule.contracts/lib/forge-std.url={ROOT / 'contracts/lib/forge-std'}", "-c", f"submodule.contracts/lib/reactive-lib-omni.url={ROOT / 'contracts/lib/reactive-lib-omni'}", "submodule", "update", "--init", "--recursive"], cwd=CLONE)
        stage = "dependencies"
        run(["cp", "-a", "--reflink=auto", str(ROOT / "node_modules"), str(CLONE / "node_modules")])
        result["dependencies"] = "Copied installed lockfile-pinned dependencies; workspace symlinks resolve inside the clean clone"
        before = subprocess.check_output(["git", "status", "--porcelain"], cwd=CLONE, text=True)
        result["statusBeforeGate"] = before
        if before:
            raise RuntimeError("Gate source clone must start clean")
        stage = "npm run gate"
        print(json.dumps({"stage": stage, "sourceCommit": head}), flush=True)
        run(["npm", "run", "gate"], cwd=CLONE)
        result["statusAfterGate"] = subprocess.check_output(["git", "status", "--porcelain"], cwd=CLONE, text=True)
        result["passed"] = True
    except (subprocess.CalledProcessError, RuntimeError) as error:
        result["failedStage"] = stage
        result["exitCode"] = error.returncode if isinstance(error, subprocess.CalledProcessError) else 1
    finally:
        result["finishedAt"] = datetime.now(timezone.utc).isoformat()
        (EVIDENCE / "gate-clean-clone.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result))
sys.exit(0 if result["passed"] else 1)
