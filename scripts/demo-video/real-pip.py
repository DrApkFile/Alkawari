import importlib.util
import json
import subprocess
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
if common.sha256(common.RECORDING) != manifest["sourceSha256"]:
    raise ValueError("Face-cam must come from the same original recording as the voice")
folder = common.ASSETS / "pip"
folder.mkdir(parents=True, exist_ok=True)
mask = folder / "rounded-mask.png"
subprocess.run(["magick", "-size", "264x264", "xc:black", "-fill", "white", "-draw", "roundrectangle 0,0 263,263 22,22", "-colorspace", "gray", str(mask)], check=True)
codec = ["-an", "-c:v", "libx264", "-preset", "ultrafast", "-crf", "18", "-threads", "1", "-g", "30", "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", "30", "-video_track_timescale", "30000", "-movflags", "+faststart"]
pieces, records, cursor = [], [], 0


def gap(frames, number):
    path = folder / f"gap-{number:02}.mp4"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", "color=c=0xeff0f2:s=264x264:r=30", "-frames:v", str(frames), *codec, str(path)], check=True)
    pieces.append(path.name)


for row in manifest["sections"]:
    first, last = row["faceStartFrame"], row["faceEndFrame"]
    if first < cursor or last <= first:
        raise ValueError("Face-cam sections overlap or have no frames")
    if first > cursor:
        gap(first - cursor, row["id"])
    frames = last - first
    duration = frames / 30
    path = folder / f"section-{row['id']:02}.mp4"
    filters = f"[0:v]crop=720:720:0:500,scale=264:264:flags=lanczos,setsar=1,setpts=(PTS-STARTPTS)/{row['tempo']},fps=30,tpad=stop_mode=clone:stop_duration=0.12,trim=end_frame={frames},format=rgb24[face];[face][1:v]alphamerge[rounded];color=c=0xeff0f2:s=264x264:r=30:d={duration}[matte];[matte][rounded]overlay=shortest=1:format=auto,format=yuv420p,fade=t=in:d=0.15:color=0xeff0f2,fade=t=out:st={max(0, duration - 0.15)}:d=0.15:color=0xeff0f2[pip]"
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(row["sourceCutStart"]), "-t", str(row["sourceCutEnd"] - row["sourceCutStart"]), "-i", str(common.RECORDING), "-loop", "1", "-framerate", "30", "-i", str(mask), "-filter_complex_threads", "1", "-filter_complex", filters, "-map", "[pip]", "-frames:v", str(frames), *codec, str(path)]
    subprocess.run(command, check=True)
    pieces.append(path.name)
    records.append({"section": row["id"], "sourceStart": row["sourceCutStart"], "sourceEnd": row["sourceCutEnd"], "tempo": row["tempo"], "firstFrame": first, "endFrame": last, "path": str(path.relative_to(common.ROOT)), "sha256": common.sha256(path)})
    cursor = last
    print(json.dumps({"section": row["id"], "frames": frames, "sourceStart": row["sourceCutStart"]}), flush=True)
if cursor < 3900:
    gap(3900 - cursor, 99)
concat = folder / "concat.txt"
concat.write_text("\n".join(f"file '{name}'" for name in pieces) + "\n")
target = common.ASSETS / "facecam.mp4"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(concat), "-c:v", "copy", "-an", "-movflags", "+faststart", str(target)], check=True)
probe = json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries", "stream=width,height,r_frame_rate,nb_frames:format=duration", "-of", "json", str(target)]))
if probe["streams"][0]["nb_frames"] != "3900" or float(probe["format"]["duration"]) != 130:
    raise ValueError("Face-cam timeline does not match the film")
common.write_json(common.EVIDENCE / "facecam.json", {"used": True, "source": manifest["source"], "sourceSha256": manifest["sourceSha256"], "position": {"x": 28, "y": 780, "width": 264, "height": 264}, "sourceCrop": {"x": 0, "y": 500, "width": 720, "height": 720}, "cornerRadius": 22, "fadeSeconds": 0.15, "picture": {"x": 320, "y": 0, "width": 1600, "height": 900}, "probe": probe, "sections": records})
