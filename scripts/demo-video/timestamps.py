import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / "video/out"
font = subprocess.check_output(["fc-match", "-f", "%{file}", "DejaVu Sans Mono"], text=True).strip()
if not Path(font).is_file():
    raise FileNotFoundError("A local font is needed to burn voiceover timestamps")
overlay = f"drawtext=fontfile={font}:text='%{{pts\\:hms}}':x=w-tw-40:y=h-th-28:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.7:boxborderw=10"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(OUTPUT / "alkawari-screen-2m10.mp4"), "-vf", overlay, "-r", "30", "-frames:v", "3900", "-c:v", "libx264", "-preset", "veryfast", "-crf", "16", "-threads", "2", "-c:a", "copy", "-movflags", "+faststart", str(OUTPUT / "alkawari-screen-2m10-timestamps.mp4")], check=True)
