import json
import math
import sys
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
source = Path(sys.argv[1]).resolve()
output = ROOT / "evidence/demo-video/review"
output.mkdir(parents=True, exist_ok=True)
beats = sorted(source.glob("beat-*.png"))
seams = sorted(source.glob("seam-*.png"))
if len(beats) != 31 or len(seams) != 70:
    raise ValueError("The review needs all 31 beat frames and 70 cut-boundary frames")


def sheet(paths, name, columns, width):
    height = round(width * 1080 / 1920)
    destination = output / name
    prefix = "beat" if paths == beats else "seam"
    filters = f"scale={width}:{height},pad={width}:{height+30}:0:0:color=0xeff0f2,drawtext=fontfile=/usr/share/fonts/TTF/DejaVuSans.ttf:fontsize=17:fontcolor=0x1e325a:text='%{{metadata\\:lavf.image2dec.source_basename}}':x=8:y={height+5},tile=layout={columns}x{math.ceil(len(paths)/columns)}:nb_frames={len(paths)}:padding=4:margin=4:color=0xeff0f2"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "1", "-pattern_type", "glob", "-export_path_metadata", "1", "-i", str(source / f"{prefix}-*.png"), "-vf", filters, "-filter_threads", "1", "-frames:v", "1", "-q:v", "2", "-update", "1", str(destination)], check=True)
    return str(destination.relative_to(ROOT))


files = [sheet(beats, "beats.jpg", 4, 480), sheet(seams, "seams.jpg", 5, 384), sheet(beats, "phone.jpg", 4, 360)]
(output / "review-sheets.json").write_text(json.dumps({"source": str(source.relative_to(ROOT)), "snapshotCommandExitCode": 143, "capturedFrames": len(beats) + len(seams), "sheets": files, "method": "FFmpeg downsampled review grids from the unchanged HyperFrames snapshot files"}, indent=2) + "\n")
print(json.dumps({"sheets": files}))
