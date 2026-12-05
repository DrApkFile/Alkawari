import hashlib
import json
import os
import shutil
import subprocess
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
PROJECT = ROOT / "video/update"
ASSETS = PROJECT / "assets"
COMPS = PROJECT / "compositions"
CAPTURE = ROOT / "evidence/demo-update/2026-12-05T17-01-06.288Z/capture.json"
record = json.loads(CAPTURE.read_text())
if record["error"] is not None:
    raise ValueError("Cannot build from a failed recording")
for folder in [ASSETS, COMPS, ROOT / "video/out"]:
    folder.mkdir(parents=True, exist_ok=True)


def link(name, source):
    path = ASSETS / name
    if not path.exists():
        path.symlink_to(os.path.relpath(source, path.parent))


link("original.mp4", ROOT / "video/out/alkawari-screen-2m10.mp4")
for name in ["fonts", "vendor", "logo.svg"]:
    link(name, ROOT / "video/assets" / name)
music = ASSETS / "music-bed.wav"
subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-stream_loop", "-1", "-i", str(ROOT / "assets/music.mp3"), "-t", "140", "-ar", "48000", "-ac", "2", str(music)], check=True)
plan = []
starts = [0, 6, 15, 20, 25]
durations = [6, 9, 5, 5, 5]
titles = ["Bills first. Then savings.", "Savings stopped exactly at the target", "Follow the public receipts", "One daily budget across plans", "Protected balance: refused by name"]
targets = [(820, 340, 1.5), (960, 530, 1.45), (960, 570, 1.3), (960, 781, 1.6), (960, 927, 1.6)]
hosts = []
for shot, start, duration, title, target in zip(record["shots"], starts, durations, titles, targets, strict=True):
    name = shot["name"]
    clip = ASSETS / f"{name}.mp4"
    command = ["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(shot["start"]), "-i", record["raw"], "-t", str(duration), "-an", "-vf", "fps=30,setsar=1", "-c:v", "libx264", "-preset", "veryfast", "-crf", "17", "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", str(clip)]
    subprocess.run(command, check=True)
    x, y, scale = target
    camera_x = max(1920 * (1 - scale), min(0, 960 - x * scale))
    camera_y = max(1080 * (1 - scale), min(0, 540 - y * scale))
    identifier = f"goal-{name}"
    label = "Unsigned review · no new transaction" if name == "summary" else "Recorded testnet proof · plans now closed"
    html = f'''<template><style>
#root{{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;background:#eff0f2}}
#{identifier}-camera{{position:absolute;inset:0;transform-origin:0 0}}
video{{width:100%;height:100%;object-fit:cover}}
.note{{position:absolute;right:100px;top:65px;padding:13px 22px;border-radius:14px;background:#1e325a;color:white;font:500 28px "Instrument Sans",sans-serif}}
.title{{position:absolute;left:100px;top:900px;max-width:1700px;background:#eff0f2;color:#1e325a;border-radius:16px;padding:18px 25px;font:400 44px Fraunces,serif}}
</style><div id="root" data-composition-id="{identifier}" data-duration="{duration}" data-width="1920" data-height="1080">
<div id="{identifier}-camera" data-layout-allow-overflow><video id="{identifier}-video" class="clip" data-start="0" data-duration="{duration}" src="assets/{name}.mp4" muted playsinline></video></div>
<div id="{identifier}-note" class="note">{label}</div><div id="{identifier}-title" class="title">{title}</div>
</div><script>const tl=gsap.timeline({{paused:true}});
tl.fromTo("#{identifier}-camera",{{scale:1,x:0,y:0}},{{scale:{scale},x:{camera_x},y:{camera_y},duration:1.2,ease:"power2.inOut"}},.4);
window.__timelines["{identifier}"]=tl;</script></template>'''
    (COMPS / f"{name}.html").write_text(html)
    hosts.append(f'<div id="{identifier}" class="clip" data-composition-id="{identifier}" data-composition-src="compositions/{name}.html" data-start="{start}" data-duration="{duration}" data-width="1920" data-height="1080" data-track-index="0" data-track-kind="graphics"></div>')
    plan.append({"name": name, "start": 90 + start, "duration": duration, "sourceStart": shot["start"], "sourceEnd": shot["start"] + duration, "source": str(Path(record["raw"]).relative_to(ROOT)), "focus": target, "caption": title, "sha256": hashlib.sha256(clip.read_bytes()).hexdigest()})
(COMPS / "goals.html").write_text('<template><div id="root" data-composition-id="goals" data-duration="30" data-width="1920" data-height="1080" style="position:absolute;inset:0;width:100%;height:100%">' + "\n".join(hosts) + '</div><script>window.__timelines["goals"]=gsap.timeline({paused:true});</script></template>')
head = '''<!doctype html><html lang="en"><head><meta charset="UTF-8"><title>Alkawari updated live demo</title><script src="assets/vendor/gsap.min.js"></script><style>
@font-face{font-family:Fraunces;src:url('assets/fonts/fraunces.woff2')}@font-face{font-family:"Instrument Sans";src:url('assets/fonts/instrument-sans.woff2')}
html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#eff0f2}#root{position:relative;width:100%;height:100%;overflow:hidden}.clip{position:absolute;inset:0}video{width:100%;height:100%;object-fit:cover}
</style></head><body>'''
mount = '<div id="goals" class="clip" data-composition-id="goals" data-composition-src="compositions/goals.html" data-start="{start}" data-duration="30" data-width="1920" data-height="1080" data-track-index="0" data-track-kind="graphics"></div>'
root = '<div id="root" data-composition-id="main" data-start="0" data-duration="{duration}" data-fps="30" data-width="1920" data-height="1080">'
tail = '</div><script>window.__timelines["main"]=gsap.timeline({paused:true});</script></body></html>'
render = PROJECT / "render"
render.mkdir(exist_ok=True)
for name in ["assets", "compositions"]:
    path = render / name
    if path.is_symlink():
        path.unlink()
    path.mkdir(exist_ok=True)
shutil.copytree(COMPS, render / "compositions", dirs_exist_ok=True)
for name in ["fonts", "vendor"]:
    shutil.copytree(ASSETS / name, render / "assets" / name, dirs_exist_ok=True)
for shot in record["shots"]:
    shutil.copy2(ASSETS / f"{shot['name']}.mp4", render / "assets" / f"{shot['name']}.mp4")
(render / "index.html").write_text(head + root.format(duration=30) + mount.format(start=0) + tail)
clips = '<video id="original-opening" class="clip" src="assets/original.mp4" data-start="0" data-duration="90" data-media-start="0" data-track-index="0" muted playsinline></video>'
clips += mount.format(start=90)
clips += '<video id="original-ending" class="clip" src="assets/original.mp4" data-start="120" data-duration="20" data-media-start="110" data-track-index="0" muted playsinline></video>'
clips += '<audio id="music-bed" class="clip" src="assets/music-bed.wav" data-start="0" data-duration="140" data-volume="0.1" data-fade-in="1" data-fade-out="2" data-track-index="1" data-track-kind="audio"></audio>'
(PROJECT / "index.html").write_text(head + root.format(duration=140) + clips + tail)
(PROJECT / "hyperframes.json").write_text(json.dumps({"authoringSkill": "hyperframes", "media": {"autoProxy": False}, "paths": {"assets": "assets", "blocks": "compositions"}}, indent=2) + "\n")
(PROJECT / "edit-plan.json").write_text(json.dumps({"duration": 140, "fps": 30, "originalRanges": [{"source": [0, 90], "start": 0}, {"source": [110, 130], "start": 120}], "newShots": plan, "capture": str(CAPTURE.relative_to(ROOT)), "pendingRecording": "assets/mine-update.mp4", "narrationStatus": "Waiting for Kene's goals and closing takes; no synthetic voice", "introCorrection": "Remove the unsupported competitor comparison at 8.3–11.24 seconds and its caption; retain the following original words", "closingCorrection": "Replace original narration; C29 numbers on the end card remain explicitly scoped to deployment 3"}, indent=2) + "\n")
print(json.dumps({"project": str(PROJECT.relative_to(ROOT)), "newFootageSeconds": 30, "timelineSeconds": 140, "narrationPending": True}))
