import importlib.util
import json
import re
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
target = common.ROOT / "video/out/alkawari-demo-final.mp4"
run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(target), "-vn", "-af", "loudnorm=I=-16:TP=-2:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True)
(common.EVIDENCE / "final-audio.log").write_text(run.stderr)
measured = json.loads(re.search(r"\{\s*\"input_i\".*?\}", run.stderr, re.S)[0])
if abs(float(measured["input_i"]) + 16) > 0.5 or float(measured["input_tp"]) >= 0:
    raise ValueError("Encoded audio loudness or peak check failed")
common.write_json(common.EVIDENCE / "final-audio.json", {"source": str(target.relative_to(common.ROOT)), "integratedLUFS": float(measured["input_i"]), "truePeakDBTP": float(measured["input_tp"]), "loudnessRangeLU": float(measured["input_lra"]), "measurement": measured})
print(json.dumps({"integratedLUFS": measured["input_i"], "truePeakDBTP": measured["input_tp"]}))
