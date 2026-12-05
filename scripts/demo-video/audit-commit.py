import json
import re
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
wallet = json.loads((Path.home() / ".config/alkawari/recorder-wallet.json").read_text())
names = subprocess.check_output(["git", "diff", "--cached", "--diff-filter=ACMR", "--name-only", "-z"], cwd=ROOT).decode().split("\0")
names = [name for name in names if name]
allowed = ["video/", "scripts/demo-video/", "evidence/demo-video/", "evidence/voiceover/", "evidence/narration/"]
patterns = [rb"gsk_[A-Za-z0-9]{20,}", rb"sk-or-v1-[A-Za-z0-9]{20,}", rb"\bsk-[A-Za-z0-9_-]{32,}", rb"-----BEGIN [A-Z ]*PRIVATE KEY-----", rb"Bearer\s+[A-Za-z0-9_.-]{20,}", rb"\b\d{8,10}:[A-Za-z0-9_-]{35}\b"]
problems = []
for name in names:
    if name not in ["tsconfig.json", "eslint.config.ts"] and not any(name.startswith(prefix) for prefix in allowed):
        problems.append(f"File outside the authorized video change: {name}")
    path = Path(name)
    if path.name.startswith(".env") or "recorder-wallet" in path.name or "__pycache__" in path.parts or ".hyperframes" in path.parts or "out" in path.parts:
        problems.append(f"Private or generated runtime file staged: {name}")
    content = subprocess.check_output(["git", "show", f":{name}"], cwd=ROOT)
    if wallet["privateKey"].encode() in content:
        problems.append(f"Recorder key detected in {name}")
    for pattern in patterns:
        if re.search(pattern, content):
            problems.append(f"Secret-shaped content detected in {name}")
    if len(content) >= 100_000_000:
        problems.append(f"File exceeds the GitHub per-file size limit: {name}")
if problems:
    raise SystemExit("\n".join(problems))
print(json.dumps({"stagedFiles": len(names), "secretsFound": False, "scopeValid": True}))
