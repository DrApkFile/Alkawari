import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
plan = json.loads((ROOT / "video/edit-plan.json").read_text())
results = []
for shot in plan["shots"]:
    path = ROOT / "video/assets/shots" / f"shot-{shot['id']:02}.mp4"
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate,nb_frames", "-of", "json", str(path)]))
    stream = probe["streams"][0]
    valid = (stream["width"], stream["height"], stream["r_frame_rate"], int(stream["nb_frames"])) == (1920, 1080, "30/1", shot["duration"] * 30) and abs(float(probe["format"]["duration"]) - shot["duration"]) < 0.001
    results.append({"shot": shot["id"], "expectedSeconds": shot["duration"], "valid": valid, "probe": probe})
stamp = datetime.now(timezone.utc).isoformat().replace(":", "-")
output = ROOT / "evidence/demo-video" / f"edit-check-{stamp}.json"
output.write_text(json.dumps({"checkedAt": stamp, "passed": all(result["valid"] for result in results), "shots": results}, indent=2) + "\n")
print(json.dumps({"evidence": str(output.relative_to(ROOT)), "passed": all(result["valid"] for result in results), "mismatches": [result["shot"] for result in results if not result["valid"]]}))
sys.exit(0 if all(result["valid"] for result in results) else 1)
