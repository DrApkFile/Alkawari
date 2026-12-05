import importlib.util
import json
import math
import re
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
captions = json.loads((common.ASSETS / "subtitles.json").read_text())
audio = json.loads((common.EVIDENCE / "audio.json").read_text())
probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels", "-of", "json", str(common.OUTPUT)]))
picture = next(stream for stream in probe["streams"] if stream["codec_type"] == "video")
sound = next(stream for stream in probe["streams"] if stream["codec_type"] == "audio")
progress = (common.EVIDENCE / "render-progress.log").read_text()
if any(int(value) for value in re.findall(r"(?:dup_frames|drop_frames)=(\d+)", progress)):
    raise ValueError("The export duplicated or dropped source frames")
if float(probe["format"]["duration"]) != 130 or (picture["codec_name"], picture["width"], picture["height"], picture["r_frame_rate"], picture["nb_frames"]) != ("h264", 1920, 1080, "30/1", "3900") or sound["codec_name"] != "aac":
    raise ValueError("Final movie does not match the requested format")


def timestamps(path):
    data = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_packets", "-show_entries", "packet=pts_time", "-of", "json", str(path)]))
    return sorted(float(packet["pts_time"]) for packet in data["packets"])


original, final = timestamps(common.SCREEN), timestamps(common.OUTPUT)
if len(original) != 3900 or len(final) != 3900 or max(abs(a - b) for a, b in zip(original, final)) > 0.000001:
    raise ValueError("The picture timing changed")
if manifest["sourceKind"] != "real recording" or audio["sourceSha256"] != common.sha256(common.RECORDING):
    raise ValueError("The final voice does not trace to mine.mp4")
for row in audio["sections"]:
    if common.sha256(common.ROOT / row["path"]) != row["sha256"]:
        raise ValueError("A recorded section changed after mixing")
checks = []
folder = common.EVIDENCE / "frames"
folder.mkdir(exist_ok=True)
for row in manifest["sections"]:
    for kind, at in [("slot", row["slotStart"]), ("speech", math.ceil((row["speechStart"] + 0.2) * 30) / 30)]:
        path = folder / f"section-{row['id']:02}-{kind}.png"
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(at), "-i", str(common.OUTPUT), "-frames:v", "1", "-threads", "1", str(path)], check=True)
        active_cues = [cue for cue in captions["cues"] if round(cue["start"], 2) <= at < round(cue["end"], 2)]
        spoken = [word for word in row["words"] if word["start"] <= at < word["end"]]
        if spoken and not any(word["id"] in cue["wordIds"] for word in spoken for cue in active_cues):
            raise ValueError("The section-start subtitle does not contain the word being spoken")
        checks.append({"section": row["id"], "kind": kind, "seconds": at, "frame": str(path.relative_to(common.ROOT)), "subtitle": [cue["text"] for cue in active_cues], "spokenWords": [word["word"] for word in spoken]})
for cue in captions["cues"]:
    if cue["pill"]["x"] < 312 or cue["pill"]["y"] < 900 or round(cue["end"], 2) - round(cue["start"], 2) < 0.999:
        raise ValueError("Subtitle safety or minimum display time failed")
run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(common.OUTPUT), "-vn", "-af", "loudnorm=I=-16:TP=-2:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True)
(common.EVIDENCE / "final-audio.log").write_text(run.stderr)
measured = json.loads(re.search(r"\{\s*\"input_i\".*?\}", run.stderr, re.S)[0])
if abs(float(measured["input_i"]) + 16) > 0.5 or float(measured["input_tp"]) >= 0:
    raise ValueError("Encoded audio loudness or peak check failed")
common.write_json(common.EVIDENCE / "verification.json", {"output": str(common.OUTPUT.relative_to(common.ROOT)), "sha256": common.sha256(common.OUTPUT), "probe": probe, "voiceKind": "real recording only", "recordingSha256": manifest["sourceSha256"], "pictureFrames": 3900, "duplicatedFrames": 0, "droppedFrames": 0, "maximumTimestampDelta": max(abs(a - b) for a, b in zip(original, final)), "facecamUsed": True, "subtitleTiming": captions["method"], "frameChecks": checks, "encodedLUFS": float(measured["input_i"]), "encodedTruePeakDBTP": float(measured["input_tp"])})
print(json.dumps({"duration": probe["format"]["duration"], "frames": 3900, "voice": "mine.mp4 only", "facecam": True, "audioLUFS": measured["input_i"]}))
