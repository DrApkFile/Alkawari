from scenes import phone

STYLE = '''#root{position:absolute;inset:0;width:100%;height:100%;pointer-events:none;font-family:"Instrument Sans",sans-serif}
#testnet-tag{position:absolute;inset:auto;left:96px;top:996px;width:630px;height:58px;pointer-events:none}
#testnet-tag>div{display:inline-flex;align-items:center;gap:12px;background:#1e325a;color:white;border-radius:12px;padding:12px 20px;font-size:28px;line-height:1.15}
.live-dot{display:inline-block;width:10px;height:10px;background:#d2b46c;border-radius:50%}
.phone{inset:auto;position:absolute;left:1420px;top:230px;width:420px;height:680px;pointer-events:none}
.phone-inner{position:absolute;inset:0;border:8px solid #1d2739;border-radius:44px;background:#f7f8fa;box-shadow:0 18px 50px rgba(30,50,90,.24);overflow:hidden}
.phone-speaker{position:absolute;left:156px;top:12px;width:92px;height:12px;border-radius:8px;background:#1d2739}
.phone-title{position:absolute;left:24px;top:49px;right:24px;color:#1e325a;font:600 30px/1.2 "Instrument Sans",sans-serif;text-align:center}
.phone-crop{position:absolute;left:12px;right:12px;top:104px;height:398px;overflow:hidden;background:#d3e0bc}
.phone-crop img{display:block;width:100%;height:auto}
.phone-label{position:absolute;left:8px;right:8px;top:520px;text-align:center;font:500 28px/1.35 "Instrument Sans",sans-serif;color:#1e325a;margin:0}
.phone-label span{display:block}'''


def write_overlays(video):
    sources = [("telegram-pay", "Screenshot From 2026-12-04 09-58-30.png", 58, 6), ("telegram-watch", "Screenshot From 2026-12-04 09-57-37.png", 80, 6), ("telegram-cap", "Screenshot From 2026-12-04 09-57-55.png", 95, 5)]
    hosts = []
    for name, filename, start, duration in sources:
        markup = phone(name, filename, 0, duration)
        timeline = f'const tl=gsap.timeline({{paused:true}});tl.fromTo("#{name}-inner",{{x:510,opacity:0}},{{x:0,opacity:1,duration:.6,ease:"power3.out"}},0);window.__timelines["{name}-panel"]=tl;'
        source = f'<template><style>{STYLE}</style><div id="root" data-composition-id="{name}-panel" data-duration="{duration}">{markup}</div><script>(()=>{{{timeline}}})();</script></template>'
        (video / "compositions" / f"{name}.html").write_text(source)
        hosts.append(f'<div id="{name}-panel" class="clip" data-composition-id="{name}-panel" data-composition-src="compositions/{name}.html" data-start="{start}" data-duration="{duration}" data-width="1920" data-height="1080" data-track-index="3" data-track-kind="graphics" style="z-index:10"></div>')
    tag = '<div id="testnet-tag" class="clip" data-start="0" data-duration="130" data-track-index="0"><div><span class="live-dot"></span>Live on testnet: real transactions</div></div>'
    source = f'<template><style>{STYLE}</style><div id="root" data-composition-id="testnet-panel" data-duration="130">{tag}</div><script>(()=>{{const tl=gsap.timeline({{paused:true}});window.__timelines["testnet-panel"]=tl;}})();</script></template>'
    (video / "compositions/testnet-tag.html").write_text(source)
    hosts.append('<div id="testnet-panel" class="clip" data-composition-id="testnet-panel" data-composition-src="compositions/testnet-tag.html" data-start="0" data-duration="130" data-width="1920" data-height="1080" data-track-index="4" data-track-kind="graphics" style="z-index:20"></div>')
    return hosts
