import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SOURCE = ROOT / "video/out/alkawari-screen-2m10.mp4"
DESTINATION = ROOT / "evidence/demo-video/review/decoded"
DESTINATION.mkdir(parents=True, exist_ok=True)
records = []
for at in [2, 15, 31, 46, 61, 69.5, 85, 89, 97.5, 108, 120, 127, 129.75]:
    output = DESTINATION / f"frame-{at:06.2f}.png"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(at), "-i", str(SOURCE), "-frames:v", "1", "-threads", "1", str(output)], check=True)
    records.append({"seconds": at, "path": str(output.relative_to(ROOT)), "sha256": hashlib.sha256(output.read_bytes()).hexdigest()})
timestamp_source = ROOT / "video/out/alkawari-screen-2m10-timestamps.mp4"
timestamp_output = DESTINATION / "timestamps-061.00.png"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", "61", "-i", str(timestamp_source), "-frames:v", "1", "-threads", "1", str(timestamp_output)], check=True)
(DESTINATION / "frames.json").write_text(json.dumps({"decodedAt": datetime.now(timezone.utc).isoformat(), "source": str(SOURCE.relative_to(ROOT)), "frames": records, "timestampFrame": str(timestamp_output.relative_to(ROOT))}, indent=2) + "\n")
print(json.dumps({"decodedFrames": len(records), "timestampFrame": str(timestamp_output.relative_to(ROOT))}))
