import hashlib
import json
import shutil
from pathlib import Path
from scenes import end_scene, screen_scene
from overlays import write_overlays

ROOT = Path(__file__).resolve().parents[2]
VIDEO = ROOT / "video"
EVIDENCE = ROOT / "evidence/demo-video"
for folder in ["compositions", "assets/fonts", "assets/telegram", "assets/vendor"]:
    (VIDEO / folder).mkdir(parents=True, exist_ok=True)
claims = (ROOT / "CLAIMS.md").read_text().splitlines()
for identifier in ["C22", "C11", "C29"]:
    row = next(line for line in claims if line.startswith(f"| {identifier} |"))
    if "| PROVEN" not in row:
        raise ValueError(f"{identifier} must be PROVEN before it can be shown")

fonts = {"fraunces.woff2": "e368dbf2d3b24ea3-s.p.20jfceqj9zyw9.woff2", "instrument-sans.woff2": "4cf231d25563e07b-s.p.2874ccu1_u7jf.woff2"}
ledger = []
for target, source in fonts.items():
    origin = ROOT / "app/.next/static/media" / source
    destination = VIDEO / "assets/fonts" / target
    if origin.exists():
        shutil.copy2(origin, destination)
    if not destination.exists():
        raise FileNotFoundError(f"The site's font asset is required: {destination}")
    ledger.append({"asset": str(destination.relative_to(VIDEO)), "source": f"Alkawari Next.js build: {source}", "sha256": hashlib.sha256(destination.read_bytes()).hexdigest()})
for filename in ["Screenshot From 2026-12-04 09-58-30.png", "Screenshot From 2026-12-04 09-57-37.png", "Screenshot From 2026-12-04 09-57-55.png"]:
    source = ROOT / "evidence/telegram" / filename
    destination = VIDEO / "assets/telegram" / filename
    shutil.copy2(source, destination)
    ledger.append({"asset": str(destination.relative_to(VIDEO)), "source": str(source.relative_to(ROOT)), "sha256": hashlib.sha256(source.read_bytes()).hexdigest(), "contentEdited": False})
shutil.copy2(ROOT / "app/public/logo.svg", VIDEO / "assets/logo.svg")
if (ROOT / "assets/music.mp3").exists():
    shutil.copy2(ROOT / "assets/music.mp3", VIDEO / "assets/music-source.mp3")
(VIDEO / "assets/asset-ledger.json").write_text(json.dumps(ledger, indent=2) + "\n")
manifest = json.loads((EVIDENCE / "shots.json").read_text())
shots = manifest["shots"]
edits = {edit["id"]: edit for edit in json.loads((VIDEO / "edit-plan.json").read_text())["shots"]}
for shot in shots:
    if shot["edit"]["ranges"] != edits[shot["id"]]["ranges"]:
        raise ValueError("Rebuild footage before changing source ranges")
    shot["edit"] = edits[shot["id"]]
(EVIDENCE / "shots.json").write_text(json.dumps(manifest, indent=2) + "\n")
if len(shots) != 11:
    raise ValueError("All eleven captured shots must be present before composing")
hosts = []
for shot in shots:
    edit = shot["edit"]
    name = f"scene-{shot['id']:02}"
    (VIDEO / "compositions" / f"{name}.html").write_text(screen_scene(shot))
    hosts.append(f'<div id="{name}" class="clip" data-composition-id="{name}" data-composition-src="compositions/{name}.html" data-start="{edit["start"]}" data-duration="{edit["duration"]}" data-width="1920" data-height="1080" data-track-index="0" data-track-kind="graphics"></div>')
(VIDEO / "compositions/end-card.html").write_text(end_scene())
hosts.append('<div id="end-card" class="clip" data-composition-id="end-card" data-composition-src="compositions/end-card.html" data-start="122" data-duration="8" data-width="1920" data-height="1080" data-track-index="0" data-track-kind="graphics"></div>')
captions = [(28.5, 7, "Written by code, not the AI"), (43.3, 4.5, "Read back from the chain"), (55.5, 8, "Paid on Unichain"), (68.1, 3.4, "Alert-only: moves no money"), (79, 3.2, "Alert-only: moves no money"), (86.2, 3.6, "Daily schedule · summary only"), (94, 5.8, "Refused by name"), (111, 4.5, "Try to break it")]
caption_markup = []
caption_tweens = []
for index, (start, duration, text) in enumerate(captions):
    caption_markup.append(f'<div id="caption-{index}" class="clip caption" data-start="{start}" data-duration="{duration}" data-track-index="0"><div id="caption-{index}-inner" class="caption-inner">{text}</div></div>')
    caption_tweens.append(f'tl.fromTo("#caption-{index}-inner",{{x:-18,opacity:0}},{{x:0,opacity:1,duration:.35,ease:"power2.out",immediateRender:false}},{start});')
caption_html = '<template><style>#root{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.caption{position:absolute;left:192px;top:884px;width:920px;height:88px}.caption-inner{display:inline-block;background:#1e325a;color:white;padding:20px 30px;border-radius:18px;font:400 40px/1.2 Fraunces,serif}</style><div id="root" data-composition-id="captions" data-duration="122">' + ''.join(caption_markup) + '</div><script>(()=>{const tl=gsap.timeline({paused:true});' + ''.join(caption_tweens) + 'window.__timelines["captions"]=tl;})();</script></template>'
(VIDEO / "compositions/captions.html").write_text(caption_html)
hosts.append('<div id="captions" class="clip" data-composition-id="captions" data-composition-src="compositions/captions.html" data-start="0" data-duration="122" data-width="1920" data-height="1080" data-track-index="2" data-track-kind="captions"></div>')
hosts.extend(write_overlays(VIDEO))
index = '''<!doctype html><html lang="en"><head><meta charset="UTF-8"/><meta name="viewport" content="width=1920,height=1080"/><title>Alkawari — real testnet screen demo</title><script src="assets/vendor/gsap.min.js"></script><style>
@font-face{font-family:Fraunces;src:url('assets/fonts/fraunces.woff2') format('woff2');font-style:normal;font-weight:100 900}
@font-face{font-family:"Instrument Sans";src:url('assets/fonts/instrument-sans.woff2') format('woff2');font-style:normal;font-weight:400 700}
*{box-sizing:border-box}html,body{margin:0;width:1920px;height:1080px;overflow:hidden;background:#eff0f2}#root{position:relative;width:100%;height:100%;overflow:hidden;font-family:"Instrument Sans",sans-serif}.clip{position:absolute;inset:0}
#testnet-tag{position:absolute;inset:auto;left:96px;top:996px;width:630px;height:58px;z-index:20;pointer-events:none}
#testnet-tag>div{display:inline-flex;align-items:center;gap:12px;background:#1e325a;color:white;border-radius:12px;padding:12px 20px;font-size:28px;line-height:1.15}
.live-dot{display:inline-block;width:10px;height:10px;background:#d2b46c;border-radius:50%}
.phone{inset:auto;position:absolute;left:1420px;top:230px;width:420px;height:680px;z-index:10;pointer-events:none}
.phone-inner{position:absolute;inset:0;border:8px solid #1d2739;border-radius:44px;background:#f7f8fa;box-shadow:0 18px 50px rgba(30,50,90,.24);overflow:hidden}
.phone-speaker{position:absolute;left:156px;top:12px;width:92px;height:12px;border-radius:8px;background:#1d2739}
.phone-title{position:absolute;left:24px;top:49px;right:24px;color:#1e325a;font:600 30px/1.2 "Instrument Sans",sans-serif;text-align:center}
.phone-crop{position:absolute;left:12px;right:12px;top:104px;height:398px;overflow:hidden;background:#d3e0bc}
.phone-crop img{display:block;width:100%;height:auto}
.phone-label{position:absolute;left:8px;right:8px;top:520px;text-align:center;font:500 28px/1.35 "Instrument Sans",sans-serif;color:#1e325a;margin:0}
.phone-label span{display:block}
</style></head><body><div id="root" data-composition-id="main" data-start="0" data-duration="130" data-fps="30" data-width="1920" data-height="1080">
''' + '\n'.join(hosts) + '''
<audio id="music-bed" class="clip" src="assets/music-bed.wav" data-start="0" data-duration="130" data-volume="0.12" data-fade-in="1" data-fade-out="2" data-track-index="5" data-track-kind="audio"></audio>
<audio id="interaction-sfx" class="clip" src="assets/interaction-sfx.wav" data-start="0" data-duration="130" data-volume="1" data-track-index="6" data-track-kind="audio"></audio>
</div><script>const tl=gsap.timeline({paused:true});
''' + '\nwindow.__timelines["main"]=tl;</script></body></html>\n'
(VIDEO / "index.html").write_text(index)
print(json.dumps({"compositions": len(hosts), "duration": 130, "fps": 30, "frames": 3900}))
