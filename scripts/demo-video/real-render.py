import importlib.util
import json
import os
import subprocess
import sys
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
audio = json.loads((common.EVIDENCE / "audio.json").read_text())
if manifest["sourceKind"] != "real recording" or audio["source"] != "assets/mine.mp4" or audio["sourceSha256"] != common.sha256(common.RECORDING):
    raise ValueError("Only the user's real recording may supply the narration")
environment = {**os.environ, "FONTCONFIG_FILE": str(common.ASSETS / "fonts.conf")}
visible = "+".join(f"between(t,{row['faceStartFrame']/30},{row['faceEndFrame']/30})" for row in manifest["sections"])


def filter_graph(preview_at=None):
    restore = f"setpts=PTS+{preview_at}/TB," if preview_at is not None else ""
    face_index = 1 if preview_at is not None else 2
    return f"[0:v]{restore}scale=1600:900:flags=lanczos,pad=1920:1080:320:0:color=0xeff0f2[screen];[{face_index}:v]{restore}setsar=1[face];[screen][face]overlay=x=28:y=780:enable='{visible}':eof_action=pass:format=auto,ass=video/narration/subtitles.ass[picture]"


if sys.argv[1] == "preview":
    at = manifest["sections"][0]["speechStart"] + 0.5
    command = ["ffmpeg", "-hide_banner", "-y", "-ss", str(at), "-i", str(common.SCREEN), "-ss", str(at), "-i", str(common.ASSETS / "facecam.mp4"), "-filter_complex_threads", "1", "-filter_complex", filter_graph(at), "-map", "[picture]", "-frames:v", "1", "-threads", "1", str(common.EVIDENCE / "preview.png")]
else:
    probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=codec_type,width,height,r_frame_rate,nb_frames", "-of", "json", str(common.SCREEN)]))
    picture = next(stream for stream in probe["streams"] if stream["codec_type"] == "video")
    if float(probe["format"]["duration"]) != 130 or (picture["width"], picture["height"], picture["r_frame_rate"], picture["nb_frames"]) != (1920, 1080, "30/1", "3900"):
        raise ValueError("Screen source is not the locked 130-second film")
    common.write_json(common.EVIDENCE / "input.json", {"screen": str(common.SCREEN.relative_to(common.ROOT)), "screenSha256": common.sha256(common.SCREEN), "recording": manifest["source"], "recordingSha256": manifest["sourceSha256"], "probe": probe, "voiceKind": "real recording only", "sourceScriptSha256": common.sha256(common.SCRIPT)})
    command = ["ffmpeg", "-hide_banner", "-y", "-i", str(common.SCREEN), "-i", str(common.ASSETS / "mix.wav"), "-i", str(common.ASSETS / "facecam.mp4"), "-filter_complex_threads", "1", "-filter_complex", filter_graph(), "-map", "[picture]", "-map", "1:a:0", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads", "2", "-pix_fmt", "yuv420p", "-r", "30", "-frames:v", "3900", "-t", "130", "-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart", "-progress", str(common.EVIDENCE / "render-progress.log"), str(common.OUTPUT)]
    common.write_json(common.EVIDENCE / "render-command.json", command)
subprocess.run(command, check=True, cwd=common.ROOT, env=environment)
