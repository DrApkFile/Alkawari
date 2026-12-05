import importlib.util
import json
import math
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
source = common.ROOT / "video/out/alkawari-screen-2m10.mp4"
target = common.ROOT / "video/out/alkawari-demo-final.mp4"
rows = json.loads((common.VOICE / "sections.json").read_text())
captions = json.loads((common.VOICE / "subtitles.json").read_text())
probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration,size:stream=codec_type,codec_name,width,height,r_frame_rate,nb_frames,sample_rate,channels", "-of", "json", str(target)]))
picture = next(stream for stream in probe["streams"] if stream["codec_type"] == "video")
sound = next(stream for stream in probe["streams"] if stream["codec_type"] == "audio")
if float(probe["format"]["duration"]) != 130 or (picture["codec_name"], picture["width"], picture["height"], picture["r_frame_rate"], picture["nb_frames"]) != ("h264", 1920, 1080, "30/1", "3900") or sound["codec_name"] != "aac":
    raise ValueError("Final export format does not match the requested delivery")


def timestamps(path):
    data = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_packets", "-show_entries", "packet=pts_time", "-of", "json", str(path)]))
    return sorted(float(packet["pts_time"]) for packet in data["packets"])


source_pts, final_pts = timestamps(source), timestamps(target)
if len(source_pts) != 3900 or len(final_pts) != 3900:
    raise ValueError("Source or output is missing picture frames")
delta = max(abs(a - b) for a, b in zip(source_pts, final_pts))
if delta > 0.000001:
    raise ValueError("Picture timestamps changed")
frames = common.EVIDENCE / "frames"
frames.mkdir(exist_ok=True)
checks = []
for row in rows:
    for kind, at in [("slot", row["slotStart"]), ("voice", math.ceil((row["start"] + 0.1) * 30) / 30)]:
        path = frames / f"section-{row['id']:02}-{kind}.png"
        subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(at), "-i", str(target), "-frames:v", "1", "-threads", "1", str(path)], check=True)
        active = [cue for cue in captions["cues"] if round(cue["start"], 2) <= at < round(cue["end"], 2)]
        checks.append({"section": row["id"], "kind": kind, "seconds": at, "frame": str(path.relative_to(common.ROOT)), "expectedSubtitle": [cue["text"] for cue in active], "voiceActive": row["start"] <= at < row["end"]})
for cue in captions["cues"]:
    if cue["pill"]["y"] < captions["picture"]["height"]:
        raise ValueError("A subtitle can overlap the recorded picture")
    if round(cue["end"], 2) - round(cue["start"], 2) < 0.999:
        raise ValueError("A subtitle is visible for less than one second")
common.write_json(common.EVIDENCE / "verification.json", {"output": str(target.relative_to(common.ROOT)), "sha256": common.sha256(target), "probe": probe, "sourceSha256": common.sha256(source), "pictureFrameCount": len(final_pts), "maximumTimestampDelta": delta, "subtitleCueCount": len(captions["cues"]), "subtitleMethod": captions["method"], "protectedPicture": captions["picture"], "frameChecks": checks, "listeningReviewPerformed": False, "listeningReviewLimitation": "This session has no audio-listening tool. Pronunciation was set directly with Kokoro phoneme input and samples were retained for audition."})
print(json.dumps({"seconds": probe["format"]["duration"], "frames": len(final_pts), "maximumTimestampDelta": delta, "frameChecks": len(checks)}))
