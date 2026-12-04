import html


def screen_scene(shot):
    edit = shot["edit"]
    scene = f"scene-{shot['id']:02}"
    prefix = f"s{shot['id']:02}"
    events = sorted([event for event in shot["events"] if event["editSeconds"] is not None], key=lambda event: event["editSeconds"])
    clicks = [event for event in events if event["type"] == "click"]
    rings = "".join(f'<div class="ripple" id="{prefix}-ripple-{index}"></div>' for index in range(len(clicks)))
    tweens = [f'const tl = gsap.timeline({{paused:true}});', f'tl.set("#{prefix}-camera",{{x:0,y:0,scale:1,transformOrigin:"0 0"}},0);']
    pointer = f"#{prefix}-pointer"
    positions = [event for event in events if event["type"] in ["pointermove", "click"]]
    if positions:
        first = positions[0]
        tweens.append(f'tl.set("{pointer}",{{x:{first["x"]},y:{first["y"]}}},0);')
        last_t = 0
        for event in positions:
            at = max(last_t, event["editSeconds"])
            delta = at - last_t
            if delta > 0.004:
                tweens.append(f'tl.to("{pointer}",{{x:{event["x"]},y:{event["y"]},duration:{delta:.5f},ease:"none"}},{last_t:.5f});')
            last_t = at
    for index, event in enumerate(clicks):
        at = event["editSeconds"]
        tweens.append(f'tl.fromTo("#{prefix}-ripple-{index}",{{x:{event["x"]-22},y:{event["y"]-22},scale:0.35,opacity:0.5}},{{scale:1.4,opacity:0,duration:0.45,ease:"power2.out",immediateRender:false}},{at:.5f});')
    for at, scale, cx, cy, tx, ty in edit["zooms"]:
        x = max(1920 * (1 - scale), min(0, tx - cx * scale))
        y = max(1080 * (1 - scale), min(0, ty - cy * scale))
        tweens.append(f'tl.to("#{prefix}-camera",{{scale:{scale},x:{x},y:{y},duration:0.65,ease:"power2.inOut"}},{at});')
    tweens.append(f'window.__timelines["{scene}"]=tl;')
    return f'''<template>
<style>
#root{{position:absolute;inset:0;width:100%;height:100%;overflow:hidden}}
#{prefix}-camera{{position:absolute;inset:0;width:1920px;height:1080px}}
#{prefix}-footage{{position:absolute;inset:0;width:1920px;height:1080px;object-fit:cover}}
#{prefix}-pointer{{position:absolute;left:0;top:0;width:34px;height:34px;z-index:3;pointer-events:none;opacity:{1 if positions else 0}}}
#{prefix}-pointer svg{{position:absolute;left:-7.083px;top:-4.25px;width:34px;height:34px;overflow:visible}}
#{prefix}-camera .ripple{{position:absolute;left:0;top:0;width:44px;height:44px;border:2px solid #b79851;border-radius:50%;background:rgba(183,152,81,.12);opacity:0;z-index:2;pointer-events:none}}
</style>
<div id="root" data-composition-id="{scene}" data-duration="{edit['duration']}" data-width="1920" data-height="1080">
<div id="{prefix}-camera" data-layout-allow-overflow>
<video id="{prefix}-footage" class="clip" src="assets/shots/shot-{shot['id']:02}.mp4" data-start="0" data-duration="{edit['duration']}" data-track-index="0" muted playsinline></video>
{rings}
<div id="{prefix}-pointer"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3 L5 19 L9 15 L12 22 L15 20.5 L11.5 14 L18 14 Z" fill="white" stroke="#141414" stroke-width="1.4" stroke-linejoin="round"/></svg></div>
</div>
</div>
<script>
(() => {{
{chr(10).join(tweens)}
}})();
</script>
</template>
'''


def end_scene():
    return '''<template>
<style>
#root{position:absolute;inset:0;width:100%;height:100%;color:#1e325a;font-family:"Instrument Sans",sans-serif}
#end-ground{position:absolute;inset:0;background:#eff0f2}
#end-content{position:absolute;inset:0;text-align:center}
#end-logo{position:absolute;width:340px;height:64px;object-fit:contain;left:790px;top:140px}
#end-tagline{position:absolute;left:280px;top:260px;width:1360px;font-family:Fraunces,serif;font-size:76px;line-height:1.14;font-weight:400;letter-spacing:-2px;margin:0}
#end-site{position:absolute;left:360px;top:474px;width:1200px;font-size:38px;margin:0;font-weight:600}
#end-github{position:absolute;left:300px;top:548px;width:1320px;font-size:28px;margin:0}
#end-metrics{position:absolute;left:200px;right:200px;top:704px;display:flex;gap:42px;justify-content:space-between}
#end-metrics>div{width:470px}
#end-metrics strong{font-family:Fraunces,serif;font-size:52px;font-weight:500;display:block;margin-bottom:18px}
#end-metrics p{font-size:28px;line-height:1.35;margin:0}
#end-metrics p span{display:block}
#end-scope{position:absolute;top:927px;left:280px;width:1360px;font-size:28px;margin:0;color:#42516b}
</style>
<div id="root" data-composition-id="end-card" data-duration="8" data-width="1920" data-height="1080">
<div id="end-ground" class="clip" data-start="0" data-duration="8" data-track-index="0"></div>
<div id="end-content" class="clip" data-start="0" data-duration="8" data-track-index="1" data-hold>
<img id="end-logo" src="assets/logo.svg" alt="Alkawari"/>
<h1 id="end-tagline">Make a promise once. The chain keeps it.</h1>
<p id="end-site">alkawari.vercel.app</p>
<p id="end-github">github.com/DrApkFile/Alkawari</p>
<div id="end-metrics">
<div><strong>0 unsafe accepted</strong><p>C22 · 180 benchmark item-runs</p></div>
<div><strong>2.5 s median</strong><p><span>C11 · Base → Unichain</span><span>4 measured testnet results</span></p></div>
<div><strong>4 exact matches</strong><p><span>C29 · Sourcify</span><span>Deployment 3 contracts</span></p></div>
</div>
<p id="end-scope">Measured evidence. Testnet only.</p>
</div>
</div>
<script>
(() => {
const tl=gsap.timeline({paused:true});
tl.fromTo("#end-logo",{y:14,opacity:0},{y:0,opacity:1,duration:.5,ease:"power2.out"},0);
tl.fromTo("#end-tagline",{y:18,opacity:0},{y:0,opacity:1,duration:.6,ease:"power2.out"},.15);
tl.fromTo(["#end-site","#end-github"],{opacity:0},{opacity:1,duration:.45,stagger:.15},.65);
tl.fromTo("#end-metrics>div",{y:12,opacity:0},{y:0,opacity:1,duration:.45,stagger:.12,ease:"power2.out"},1.2);
tl.fromTo("#end-scope",{opacity:0},{opacity:1,duration:.4},1.9);
window.__timelines["end-card"]=tl;
})();
</script>
</template>
'''


def phone(identifier, filename, start, duration):
    return f'''<div id="{identifier}" class="phone clip" data-start="{start}" data-duration="{duration}" data-track-index="3" data-track-kind="graphics">
<div class="phone-inner" id="{identifier}-inner" data-layout-allow-overflow>
<div class="phone-speaker"></div><div class="phone-title">Telegram</div>
<div class="phone-crop"><img src="assets/telegram/{html.escape(filename)}" alt="Unedited Telegram messages from the live proof run"/></div>
<p class="phone-label"><span>Telegram alert</span><span>(from our live proof run)</span></p>
</div></div>'''
