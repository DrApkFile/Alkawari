import importlib.util
import json
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
verification = json.loads((common.EVIDENCE / "verification.json").read_text())
folder = common.EVIDENCE / "review"
folder.mkdir(exist_ok=True)
for kind in ["slot", "speech"]:
    strips = []
    for check in verification["frameChecks"]:
        if check["kind"] != kind:
            continue
        target = folder / f"section-{check['section']:02}-{kind}.png"
        label = f"Section {check['section']} | {check['seconds']:.3f}s | {kind}"
        subprocess.run(["magick", str(common.ROOT / check["frame"]), "-crop", "1600x126+312+954", "+repage", "-background", "#eff0f2", "-gravity", "north", "-splice", "0x35", "-font", str(common.ASSETS / "fonts/instrument-sans.ttf"), "-pointsize", "23", "-fill", "#142032", "-annotate", "+0+3", label, str(target)], check=True)
        strips.append(str(target))
    subprocess.run(["magick", *strips, "-append", str(folder / f"{kind}-subtitles.png")], check=True)
    tiles = [str(common.ROOT / check["frame"]) for check in verification["frameChecks"] if check["kind"] == kind]
    subprocess.run(["magick", "montage", *tiles, "-thumbnail", "640x360", "-tile", "2x5", "-geometry", "+4+4", "-background", "#eff0f2", str(folder / f"{kind}-frames.png")], check=True)
print(json.dumps({"frames": len(verification["frameChecks"]), "contactSheets": 4}))
