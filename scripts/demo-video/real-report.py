import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
verification = json.loads((common.EVIDENCE / "verification.json").read_text())
audio = json.loads((common.EVIDENCE / "audio.json").read_text())
corrections = json.loads((common.ASSETS / "corrections.json").read_text())
captions = json.loads((common.ASSETS / "subtitles.json").read_text())


def clock(seconds):
    return f"{int(seconds // 60)}:{seconds % 60:06.3f}"


lines = ["# Real recorded narration", "", f"Output: `{verification['output']}`. Exactly {verification['probe']['format']['duration']} seconds, {verification['pictureFrames']} frames, H.264 1920×1080 at 30 fps with AAC stereo audio.", "", f"Narration and face-cam source: `{manifest['source']}`. SHA-256 `{manifest['sourceSha256']}`. No synthetic narration is used. Retired Kokoro material is in `video/discarded/kokoro/`.", "", "All ten sections matched in order; none were omitted or reused. The greeting and spoken asides are retained. The table distinguishes the first spoken word from the earlier room-tone pre-roll.", "", "| Section | First word | Clip starts | Clip ends | Clip length | Speed | Earlier |", "| --- | --- | --- | --- | --- | --- | --- |"]
for row in manifest["sections"]:
    lines.append(f"| {row['id']} | {clock(row['speechStart'])} | {clock(row['clipStart'])} | {clock(row['clipEnd'])} | {row['duration']:.3f}s | {row['tempo']:.2f}× | {row['earlierSeconds']:.3f}s |")
lines += ["", "No section was sped up. Only the closing moves earlier, by 0.410 seconds, to preserve its complete ending. Cuts preserve up to 0.15 seconds of original room tone on each side, capped at the midpoint of short original pauses to avoid duplicated audio. Fades last 30 ms. The source begins at its first word, so no preceding room tone exists there.", "", f"Voice treatment: {audio['highPassHz']} Hz single-pole high-pass; no noise reduction; two-pass normalization measured {audio['voiceMeasuredLUFS']:.2f} LUFS. Encoded full mix: {verification['encodedLUFS']:.2f} LUFS, {verification['encodedTruePeakDBTP']:.2f} dBTP. Music gain is −20 dB in gaps and −28 dB under speech, with a 0.4-second release. Original clicks and keystrokes are retained at 0.75 gain.", "", f"Subtitles: {len(captions['cues'])} phrase groups, actual corrected Whisper word timings shifted with each section. Minimum display {min(cue['end'] - cue['start'] for cue in captions['cues']):.3f}s; maximum {max(len(line) for cue in captions['cues'] for line in cue['lines'])} characters per line; at most two lines. Instrument Sans Medium, white, rounded translucent dark background. A reserved bottom caption area and left face-cam area prevent coverage of the source picture, including zooms, Telegram and the corner tag.", "", "Face-cam is used: real source video, cropped to a rounded 264×264 picture at (28,780), faded in/out with each recorded section. The original screen picture is proportionally fitted to 1600×900 at (320,0), preserving its full contents and original timing.", "", "## Transcript corrections", "", "Opening name: Kenny → Kene, explicitly confirmed by the user. Proper-name capitalization is normalized for Base, USDC and Telegram. Other display-word corrections:", ""]
for correction in corrections["replacements"]:
    lines.append(f"- {' '.join(correction['expected'])} → {correction['text']}: {correction['reason']}.")
lines += ["", "Three word boundaries around the medium model's 30-second chunk edge use independent small.en word timestamps. The original raw outputs, corrections and repair provenance are retained. Spoken wording such as ‘That's basically it,’ ‘Alerts me,’ ‘The rules,’ and ‘not even moved’ is kept rather than replaced with the reference script.", "", "## Validation", "", "FFprobe confirms 130 seconds, 3900 picture frames, and zero timestamp difference from the source movie. The corrected export has zero duplicated or dropped frames. The first export was rejected because inconsistent face-cam color metadata triggered filter reinitialization; its logs and rejection record remain under first-pass-color-sync/. Extracted frames at every slot start and each section's spoken onset are in `evidence/narration/frames/`; subtitle-word containment and disjoint overlay areas are checked by `real-verify.py`. Contact sheets are in `evidence/narration/review/`. This checks the generated picture and ASR alignment; no claim of human listening is made.", "", f"Final SHA-256: `{verification['sha256']}`."]
(common.EVIDENCE / "REPORT.md").write_text("\n".join(lines) + "\n")
print(json.dumps({"report": "evidence/narration/REPORT.md", "sections": len(manifest["sections"])}))
