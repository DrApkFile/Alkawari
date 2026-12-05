import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "video/out"
EVIDENCE = ROOT / "evidence/demo-update"
original = OUT / "alkawari-screen-2m10.mp4"
goals = OUT / "alkawari-goals-30s.mp4"
output = OUT / "alkawari-screen-2m20.mp4"


def probe(path):
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames", "-of", "json", str(path)]))


for path, duration in [(original, 130), (goals, 30)]:
    info = probe(path)
    video = next(stream for stream in info["streams"] if stream["codec_type"] == "video")
    if float(info["format"]["duration"]) != duration or (video["width"], video["height"], video["r_frame_rate"]) != (1920, 1080, "30/1"):
        raise ValueError(f"Unexpected input format: {path.name}")
graph = "[0:v]split=2[first][last];[first]trim=start=0:end=90,setpts=PTS-STARTPTS[opening];[last]trim=start=110:end=130,setpts=PTS-STARTPTS[ending];[1:v]setpts=PTS-STARTPTS[goals];[opening][goals][ending]concat=n=3:v=1:a=0[picture];[2:a]atrim=duration=140,asetpts=PTS-STARTPTS,volume=0.1,afade=t=in:d=1,afade=t=out:st=138:d=2[music];[3:a]asplit=2[early][late];[early]atrim=end=90,asetpts=PTS-STARTPTS[clicks];[late]atrim=start=110:end=130,asetpts=PTS-STARTPTS,adelay=120000|120000[tailclicks];[music][clicks][tailclicks]amix=inputs=3:duration=first:normalize=0[audio]"
command = ["ffmpeg", "-hide_banner", "-loglevel", "warning", "-y", "-i", str(original), "-i", str(goals), "-stream_loop", "-1", "-i", str(ROOT / "assets/music.mp3"), "-i", str(ROOT / "video/assets/interaction-sfx.wav"), "-filter_complex_threads", "1", "-filter_complex", graph, "-map", "[picture]", "-map", "[audio]", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads", "2", "-pix_fmt", "yuv420p", "-r", "30", "-frames:v", "4200", "-t", "140", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-progress", str(EVIDENCE / "assembly-progress.log"), str(output)]
(EVIDENCE / "assembly-command.json").write_text(json.dumps(command, indent=2) + "\n")
subprocess.run(command, check=True)
info = probe(output)
video = next(stream for stream in info["streams"] if stream["codec_type"] == "video")
audio = next(stream for stream in info["streams"] if stream["codec_type"] == "audio")
passed = float(info["format"]["duration"]) == 140 and (video["width"], video["height"], video["r_frame_rate"], video["nb_frames"], video["codec_name"], audio["codec_name"]) == (1920, 1080, "30/1", "4200", "h264", "aac")
report = {"classification": "updated real screen footage; music and original interaction sounds; narration awaiting user's recording", "output": str(output.relative_to(ROOT)), "passed": passed, "probe": info, "sources": [{"path": str(path.relative_to(ROOT)), "sha256": hashlib.file_digest(path.open("rb"), "sha256").hexdigest()} for path in [original, goals, ROOT / "assets/music.mp3"]], "newTransactions": [], "pendingRecording": "assets/mine-update.mp4"}
(EVIDENCE / "output.json").write_text(json.dumps(report, indent=2) + "\n")
if not passed:
    raise ValueError("Updated video failed exact output checks")
print(json.dumps({"output": report["output"], "duration": 140, "frames": 4200, "passed": True}))
