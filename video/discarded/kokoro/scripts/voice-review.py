import importlib.util
import json
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
verification = json.loads((common.EVIDENCE / "verification.json").read_text())
scratch = Path("/tmp/alkawari-voice-qa")
scratch.mkdir(exist_ok=True)
font = subprocess.check_output(["fc-match", "-f", "%{file}", "DejaVu Sans Mono"], text=True)
for kind in ["slot", "voice"]:
    images = []
    for record in verification["frameChecks"]:
        if record["kind"] != kind:
            continue
        destination = scratch / f"section-{record['section']:02}-{kind}.png"
        label = f"Section {record['section']:02} / {kind} start / {record['seconds']:.3f}s / voice {'active' if record['voiceActive'] else 'silent'}"
        subprocess.run(["magick", str(common.ROOT / record["frame"]), "-crop", "1920x126+0+954", "+repage", "-gravity", "northwest", "-background", "#eff0f2", "-splice", "0x30", "-font", font, "-pointsize", "20", "-fill", "#1e325a", "-annotate", "+20+0", label, str(destination)], check=True)
        images.append(str(destination))
    subprocess.run(["magick", *images, "-append", str(common.EVIDENCE / f"review-{kind}-starts.png")], check=True)
print(json.dumps({"sheets": ["review-slot-starts.png", "review-voice-starts.png"], "sourceFrames": len(verification["frameChecks"])}))
