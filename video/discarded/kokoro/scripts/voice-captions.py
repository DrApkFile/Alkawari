import importlib.util
import json
import subprocess
import textwrap
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
rows = json.loads((common.VOICE / "sections.json").read_text())
font = common.VOICE / "fonts/instrument-sans.ttf"
cues = []


def clock(seconds):
    ticks = round(seconds * 100)
    return f"{ticks // 360000}:{ticks // 6000 % 60:02}:{ticks // 100 % 60:02}.{ticks % 100:02}"


def rounded(width, height, radius=16):
    w, h, r, c = width, height, radius, round(radius * 0.552285)
    return f"m {r} 0 l {w-r} 0 b {w-r+c} 0 {w} {r-c} {w} {r} l {w} {h-r} b {w} {h-r+c} {w-r+c} {h} {w-r} {h} l {r} {h} b {r-c} {h} 0 {h-r+c} 0 {h-r} l 0 {r} b 0 {r-c} {r-c} 0 {r} 0"


for row in rows:
    groups = []
    for source_line in row["lines"]:
        for line in textwrap.wrap(source_line, width=78, break_long_words=False, break_on_hyphens=False):
            candidate = f"{groups[-1]} {line}" if groups else line
            wrapped = textwrap.wrap(candidate, width=42, break_long_words=False, break_on_hyphens=False)
            if groups and len(candidate) <= 78 and len(wrapped) <= 2:
                groups[-1] = candidate
            else:
                groups.append(line)
    if " ".join(groups) != row["text"]:
        raise ValueError("Caption text differs from the supplied script")
    weights = [len(text) for text in groups]
    if len(groups) > row["duration"]:
        raise ValueError("Too many captions to display each for one second")
    low, high = 0.0, row["duration"]
    for _ in range(70):
        scale = (low + high) / 2
        if sum(max(1, scale * weight) for weight in weights) > row["duration"]:
            high = scale
        else:
            low = scale
    at = row["start"]
    for index, text in enumerate(groups):
        duration = max(1, low * weights[index])
        end = row["end"] if index + 1 == len(groups) else at + duration
        lines = textwrap.wrap(text, width=42, break_long_words=False, break_on_hyphens=False)
        if len(lines) > 2 or any(len(line) > 42 for line in lines) or end - at < 0.999:
            raise ValueError("Caption line count, width or minimum display time failed")
        dimensions = subprocess.check_output(["magick", "-font", str(font), "-pointsize", "40", f"label:{chr(10).join(lines)}", "-format", "%w %h", "info:"], text=True).split()
        width, height = int(dimensions[0]) + 52, int(dimensions[1]) + 16
        if height > 122 or width > 1700:
            raise ValueError(f"Caption does not fit the reserved band: {text}")
        cues.append({"section": row["id"], "start": round(at, 6), "end": round(end, 6), "lines": lines, "text": text, "pill": {"x": round(960 - width / 2), "y": round(1018 - height / 2), "width": width, "height": height}})
        at = end

header = """[Script Info]
ScriptType: v4.00+
PlayResX: 1920
PlayResY: 1080
WrapStyle: 2
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Voice,Instrument Sans,40,&H00FFFFFF,&H00FFFFFF,&HFF000000,&HFF000000,0,0,0,0,100,100,0,0,1,0,0,5,0,0,0,1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
events = []
for cue in cues:
    pill = cue["pill"]
    start, end = clock(cue["start"]), clock(cue["end"])
    drawing = f"{{\\an7\\pos({pill['x']},{pill['y']})\\p1\\1c&H321E14&\\1a&H73&\\bord0\\shad0}}{rounded(pill['width'], pill['height'])}"
    text = "\\N".join(cue["lines"])
    events.append(f"Dialogue: 0,{start},{end},Voice,,0,0,0,,{drawing}")
    events.append(f"Dialogue: 1,{start},{end},Voice,,0,0,0,,{{\\an5\\pos(960,1018)\\b500\\q2}}{text}")
(common.VOICE / "subtitles.ass").write_text(header + "\n".join(events) + "\n")
common.write_json(common.VOICE / "subtitles.json", {"method": "Phrases from the unchanged script; section duration distributed by character count, with a one-second minimum", "nativeWordTimestamps": False, "font": "Instrument Sans", "weight": 500, "fontSize": 40, "picture": {"x": 112, "y": 0, "width": 1696, "height": 954}, "cues": cues})
print(json.dumps({"cues": len(cues), "minimumSeconds": min(cue['end'] - cue['start'] for cue in cues), "maximumCharacters": max(len(line) for cue in cues for line in cue['lines'])}))
