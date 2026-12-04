import hashlib
import json
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
EVIDENCE = ROOT / "evidence/demo-video"
VIDEO = ROOT / "video"
PLAN = json.loads((VIDEO / "edit-plan.json").read_text())
FPS = PLAN["fps"]
SCRATCH = Path("/tmp/alkawari-screen-edit")
for path in [SCRATCH, EVIDENCE / "clips", VIDEO / "assets/shots"]:
    path.mkdir(parents=True, exist_ok=True)


def run(args):
    subprocess.run(args, check=True)


def probe(path):
    return json.loads(subprocess.check_output(["ffprobe", "-v", "error", "-show_entries", "format=duration:stream=width,height,r_frame_rate", "-of", "json", str(path)]))


def read_lines(path):
    return [json.loads(line) for line in path.read_text().splitlines()] if path.exists() else []


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


sessions = [json.loads(path.read_text()) for path in sorted(EVIDENCE.glob("shots-*.json"))]
shots = []
for edit in PLAN["shots"]:
    candidates = [(session, shot) for session in sessions if session["error"] is None for shot in session["shots"] if shot["id"] == edit["id"]]
    session, source = candidates[-1]
    raw = EVIDENCE / "raw" / Path(session["raw"]).name
    metadata = probe(raw)
    actual_end = min(source["end"], float(metadata["format"]["duration"]))
    events = [event for event in read_lines(EVIDENCE / f"inputs-{session['session']}.jsonl") if event["shot"] == source["id"]]
    full_clip = EVIDENCE / "clips" / f"shot-{source['id']:02}.mp4"
    if not full_clip.exists():
        run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "1", "-ss", str(source["start"]), "-i", str(raw), "-t", str(actual_end - source["start"]), "-an", "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(full_clip)])
    segments = []
    timeline = 0
    for index, (start, end, duration) in enumerate(edit["ranges"]):
        frames = round(duration * FPS)
        segment = SCRATCH / f"shot-{source['id']:02}-{index}.mp4"
        ratio = duration / (end - start)
        if not segment.exists() or abs(float(probe(segment)["format"]["duration"]) - duration) > 0.02:
            run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-threads", "1", "-ss", str(start), "-t", str(end - start), "-i", str(raw), "-an", "-vf", f"setpts=(PTS-STARTPTS)*{ratio},fps={FPS},tpad=stop_mode=clone:stop_duration=0.12", "-frames:v", str(frames), "-c:v", "libx264", "-preset", "fast", "-crf", "18", "-threads", "2", "-pix_fmt", "yuv420p", str(segment)])
        segments.append({"sourceStart": start, "sourceEnd": end, "start": timeline, "duration": duration, "frames": frames, "path": str(segment)})
        timeline += duration
    if round(timeline * FPS) != round(edit["duration"] * FPS):
        raise ValueError("Edit frame count differs from the brief")
    concat = SCRATCH / f"shot-{source['id']:02}.txt"
    concat.write_text("".join(f"file '{segment['path']}'\n" for segment in segments))
    output = VIDEO / "assets/shots" / f"shot-{source['id']:02}.mp4"
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "concat", "-safe", "0", "-i", str(concat), "-an", "-c", "copy", "-movflags", "+faststart", str(output)])
    output_probe = probe(output)
    if abs(float(output_probe["format"]["duration"]) - edit["duration"]) > 0.02:
        raise ValueError(f"Encoded shot {source['id']} has the wrong duration")
    for event in events:
        event["rawClipSeconds"] = event["sessionSeconds"] - source["start"]
        event["editSeconds"] = None
        for segment in segments:
            if segment["sourceStart"] <= event["sessionSeconds"] < segment["sourceEnd"]:
                event["editSeconds"] = segment["start"] + (event["sessionSeconds"] - segment["sourceStart"]) * segment["duration"] / (segment["sourceEnd"] - segment["sourceStart"])
                break
    shot = {**source, "session": session["session"], "startedAtEpochMs": session["startedAtEpochMs"], "raw": str(raw.relative_to(ROOT)), "rawClip": str(full_clip.relative_to(ROOT)), "edit": edit, "segments": [{key: value for key, value in segment.items() if key != "path"} for segment in segments], "events": events, "focus": [focus for focus in read_lines(EVIDENCE / f"focus-{session['session']}.jsonl") if focus["shot"] == source["id"]], "output": str(output.relative_to(ROOT)), "probe": output_probe, "sha256": sha(output)}
    shots.append(shot)
    (EVIDENCE / "shots.json").write_text(json.dumps({"fps": FPS, "viewport": {"width": 1920, "height": 1080}, "timestampReference": "Browser performance.timeOrigin + performance.now; source seconds relative to page creation", "shots": shots}, indent=2) + "\n")
    print(json.dumps({"shot": source["id"], "duration": output_probe["format"]["duration"], "sha256": shot["sha256"]}), flush=True)
