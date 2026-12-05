import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
source = common.ROOT / "video/out/alkawari-screen-2m10.mp4"
target = common.ROOT / "video/out/alkawari-demo-final.mp4"
filters = "scale=1696:954:flags=lanczos,pad=1920:1080:112:0:color=0xeff0f2,ass=video/voiceover/subtitles.ass"
environment = {**os.environ, "FONTCONFIG_FILE": str(common.VOICE / "fonts.conf")}
mode = sys.argv[1]
if mode == "preview":
    rows = json.loads((common.VOICE / "sections.json").read_text())
    at = rows[0]["start"] + 0.1
    subprocess.run(["ffmpeg", "-hide_banner", "-y", "-ss", str(at), "-i", str(source), "-vf", f"setpts=PTS+{at}/TB,{filters}", "-frames:v", "1", "-threads", "1", str(common.EVIDENCE / "subtitle-preview.png")], check=True, cwd=common.ROOT, env=environment)
else:
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate,nb_frames", "-of", "json", str(source)]))
    picture = next(stream for stream in probe["streams"] if stream["codec_type"] == "video")
    if float(probe["format"]["duration"]) != 130 or (picture["width"], picture["height"], picture["r_frame_rate"], picture["nb_frames"]) != (1920, 1080, "30/1", "3900"):
        raise ValueError("The source video does not have the locked input format")
    common.write_json(common.EVIDENCE / "input.json", {"path": str(source.relative_to(common.ROOT)), "sha256": common.sha256(source), "probe": probe, "scriptSha256": common.sha256(common.SCRIPT), "fontSha256": common.sha256(common.VOICE / "fonts/instrument-sans.ttf")})
    command = ["ffmpeg", "-hide_banner", "-y", "-i", str(source), "-i", str(common.VOICE / "mix.wav"), "-map", "0:v:0", "-map", "1:a:0", "-vf", filters, "-filter_threads", "1", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads", "2", "-pix_fmt", "yuv420p", "-r", "30", "-frames:v", "3900", "-t", "130", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-progress", str(common.EVIDENCE / "render-progress.log"), str(target)]
    common.write_json(common.EVIDENCE / "render-command.json", command)
    subprocess.run(command, check=True, cwd=common.ROOT, env=environment)
