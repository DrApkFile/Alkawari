import importlib.util
import json
import subprocess
import textwrap
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
font = common.ASSETS / "fonts/instrument-sans.ttf"
cues = []


def wrap(words):
    text = " ".join(word["word"] for word in words)
    if len(text) <= 42:
        return [text]
    candidates = [(text[:index], text[index + 1:]) for index, char in enumerate(text) if char == " " and index <= 42 and len(text) - index - 1 <= 42]
    if candidates:
        return list(min(candidates, key=lambda pair: abs(len(pair[0]) - len(pair[1])) - (20 if pair[0].endswith((".", ",", ";", ":", "?", "!")) else 0)))
    return textwrap.wrap(text, width=42, break_long_words=False, break_on_hyphens=False)


def clock(seconds):
    ticks = round(seconds * 100)
    return f"{ticks // 360000}:{ticks // 6000 % 60:02}:{ticks // 100 % 60:02}.{ticks % 100:02}"


def rounded(width, height, radius=16):
    w, h, r, c = width, height, radius, round(radius * 0.552285)
    return f"m {r} 0 l {w-r} 0 b {w-r+c} 0 {w} {r-c} {w} {r} l {w} {h-r} b {w} {h-r+c} {w-r+c} {h} {w-r} {h} l {r} {h} b {r-c} {h} 0 {h-r+c} 0 {h-r} l 0 {r} b 0 {r-c} {r-c} 0 {r} 0"


for row in manifest["sections"]:
    groups, current = [], []
    for word in row["words"]:
        candidate = [*current, word]
        if current and (len(wrap(candidate)) > 2 or sum(len(item["word"]) + 1 for item in candidate) > 78):
            groups.append(current)
            current = []
        current.append(word)
        duration = current[-1]["end"] - current[0]["start"]
        if duration >= 1.2 and word["word"].endswith((".", "?", "!", ";", ",")):
            groups.append(current)
            current = []
    if current:
        if groups and current[-1]["end"] - current[0]["start"] < 1 and len(wrap([*groups[-1], *current])) <= 2:
            groups[-1].extend(current)
        else:
            groups.append(current)
    for index, group in enumerate(groups):
        lines = wrap(group)
        start, end = group[0]["start"], group[-1]["end"]
        next_start = groups[index + 1][0]["start"] if index + 1 < len(groups) else row["slotEnd"]
        end = min(next_start, max(end, start + 1))
        if len(lines) > 2 or any(len(line) > 42 for line in lines) or end - start < 0.999:
            raise ValueError(f"Subtitle grouping needs review in section {row['id']}")
        dimensions = subprocess.check_output(["magick", "-font", str(font), "-pointsize", "40", f"label:{chr(10).join(lines)}", "-format", "%w %h", "info:"], text=True).split()
        width, height = int(dimensions[0]) + 52, int(dimensions[1]) + 16
        pill = {"x": round(960 - width / 2), "y": round(1018 - height / 2), "width": width, "height": height}
        if pill["x"] < 312 or pill["y"] < 900 or pill["y"] + height > 1080:
            raise ValueError("Subtitles overlap the face-cam, picture or canvas edge")
        cues.append({"section": row["id"], "start": start, "end": end, "text": " ".join(word["word"] for word in group), "lines": lines, "wordIds": [word["id"] for word in group], "sourceWordIds": [source for word in group for source in word["sourceWordIds"]], "pill": pill})
for row in manifest["sections"]:
    expected = [word["id"] for word in row["words"]]
    used = [index for cue in cues if cue["section"] == row["id"] for index in cue["wordIds"]]
    if expected != used:
        raise ValueError("Subtitles dropped, duplicated or reordered spoken words")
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
    events.extend([f"Dialogue: 0,{start},{end},Voice,,0,0,0,,{drawing}", f"Dialogue: 1,{start},{end},Voice,,0,0,0,,{{\\an5\\pos(960,1018)\\b500\\q2}}{text}"])
(common.ASSETS / "subtitles.ass").write_text(header + "\n".join(events) + "\n")
common.write_json(common.ASSETS / "subtitles.json", {"method": "Actual spoken words with placed Whisper word timestamps; corrected clusters retain their original source interval", "source": manifest["source"], "font": "Instrument Sans Medium", "fontSize": 40, "cues": cues})
print(json.dumps({"cues": len(cues), "minimumSeconds": min(cue["end"] - cue["start"] for cue in cues), "maximumCharacters": max(len(line) for cue in cues for line in cue["lines"])}))
