import hashlib
import json
import subprocess
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VIDEO = ROOT / "video"
EVIDENCE = ROOT / "evidence/demo-video"
files = [VIDEO / "out/alkawari-screen-2m10.mp4", VIDEO / "out/alkawari-screen-2m10-timestamps.mp4"]
results = []
for path in files:
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels", "-of", "json", str(path)]))
    picture = next(stream for stream in probe["streams"] if stream["codec_type"] == "video")
    sound = next(stream for stream in probe["streams"] if stream["codec_type"] == "audio")
    if (picture["width"], picture["height"], picture["r_frame_rate"], picture["nb_frames"]) != (1920, 1080, "30/1", "3900"):
        raise ValueError(f"Unexpected picture format in {path}")
    if abs(float(probe["format"]["duration"]) - 130) > 0.001:
        raise ValueError(f"Duration must be exactly 130 seconds: {path}")
    results.append({"path": str(path.relative_to(ROOT)), "sha256": hashlib.sha256(path.read_bytes()).hexdigest(), "probe": probe, "audioChannels": sound["channels"]})
(EVIDENCE / "output-verification.json").write_text(json.dumps({"checkedAt": datetime.now(timezone.utc).isoformat(), "outputs": results}, indent=2) + "\n")
print(json.dumps(results, indent=2))
