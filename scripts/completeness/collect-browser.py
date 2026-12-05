import hashlib
import json
import shutil
import struct
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
RESULTS = ROOT / "app/test-results"
EVIDENCE = ROOT / "evidence/completeness"
last = json.loads((RESULTS / ".last-run.json").read_text())
if last.get("status") != "passed":
    raise RuntimeError("The browser run did not pass; its failures were preserved")
records = []
for name in ["controls-390.png", "funding-390.png", "funding-desktop.png"]:
    matches = list(RESULTS.rglob(name))
    if len(matches) != 1:
        raise RuntimeError(f"Expected one browser artifact for {name}; found {len(matches)}")
    source = matches[0]
    destination = EVIDENCE / f"controlled-{name}"
    shutil.copy2(source, destination)
    content = destination.read_bytes()
    if content[:8] != b"\x89PNG\r\n\x1a\n":
        raise RuntimeError(f"Invalid PNG: {name}")
    width, height = struct.unpack(">II", content[16:24])
    records.append({"path": str(destination.relative_to(ROOT)), "source": str(source.relative_to(ROOT)), "sha256": hashlib.sha256(content).hexdigest(), "width": width, "height": height})
report = {"generatedAt": datetime.now(timezone.utc).isoformat(), "kind": "Controlled browser fixtures for layout and transaction recovery; not live chain execution proof", "playwright": last, "images": records}
(EVIDENCE / "controlled-browser.json").write_text(json.dumps(report, indent=2) + "\n")
print(json.dumps(report))
