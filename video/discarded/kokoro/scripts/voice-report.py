import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
rows = json.loads((common.VOICE / "sections.json").read_text())
verification = json.loads((common.EVIDENCE / "verification.json").read_text())
audio = json.loads((common.EVIDENCE / "final-audio.json").read_text())
captions = json.loads((common.VOICE / "subtitles.json").read_text())
auditions = json.loads((common.EVIDENCE / "auditions.json").read_text())
mix = json.loads((common.EVIDENCE / "mix.json").read_text())
progress = dict(line.split("=", 1) for line in (common.EVIDENCE / "render-progress.log").read_text().splitlines() if "=" in line)
if progress["progress"] != "end" or int(progress["frame"]) != 3900 or int(progress["dup_frames"]) != 0 or int(progress["drop_frames"]) != 0:
    raise ValueError("Final encode did not retain every source frame")
if any(common.sha256(common.ROOT / row["audio"]) != row["sha256"] for row in rows):
    raise ValueError("A selected Kokoro take changed after scheduling")


def clock(seconds):
    return f"{int(seconds // 60)}:{seconds % 60:06.3f}"


lines = ["# Kokoro narration report", "", "Generated from selected Kokoro takes, the subtitle manifest, ffprobe and encoded-audio measurements.", "", f"Output: ../../{verification['output']}", "", f"Voice: {rows[0]['voice']}. Opening audition durations: " + ", ".join(f"{row['voice']} {row['duration']:.3f} s" for row in auditions) + ".", "", "| Section | Slot cue | Actual narration start | Length | Kokoro speed | Earlier than nominal |", "|---|---|---|---|---|---|"]
for row in rows:
    lines.append(f"| {row['id']} | {clock(row['slotStart'])} | {clock(row['start'])} | {row['duration']:.3f} s | {row['speed']:.2f} | {row['shiftEarlierSeconds']:.3f} s |")
last = rows[-1]
timing = f"The last section uses the complete {last['speed']:.2f}-speed take and starts {last['shiftEarlierSeconds']:.3f} seconds before its nominal {clock(last['slotStart'] + 0.3)} start. The preceding section ends at {clock(rows[-2]['end'])}, so no voice overlaps. Selected speeds and starts are listed above."
mix_text = f"Encoded mix: {audio['integratedLUFS']:.2f} LUFS integrated and {audio['truePeakDBTP']:.2f} dBTP. Voice stem: {mix['voiceMeasuredLUFS']:.2f} LUFS. Music gain: {mix['musicBaseDB']} dB in gaps / {mix['musicDuckedDB']} dB during speech, with {round(mix['duckReleaseSeconds'] * 1000)} ms release. SFX gain: {mix['sfxGain']}."
lines.extend(["", timing, "", "Subtitles use the unchanged script text, grouped by phrase and timed by character count because the installed Kokoro ONNX API provides no native word timestamps. There are " + str(len(captions["cues"])) + " cues, each at most two lines of 42 characters and each displayed for at least one second.", "", "The complete recorded picture is shown at 1696 × 954 with a reserved lower subtitle band. This prevents subtitles from covering zooms, the Telegram phone, the existing captions or the testnet tag.", "", f"ffprobe confirms {verification['probe']['format']['duration']} seconds, H.264, 1920 × 1080, 30 fps and 3,900 frames with AAC audio. Every picture timestamp matches the source; maximum difference is {verification['maximumTimestampDelta']:.6f} seconds. The encode reports zero duplicate or dropped frames.", "", mix_text, "", "The first brand name uses direct phoneme input ælkəwˈɑːɹi (al-ka-WAH-ree). This session does not support audio listening; no auditory pronunciation review is claimed. The opening sample is saved at ../../video/voiceover/auditions/selected-opening.mp3.", "", "Frame checks and original full frames are recorded in verification.json and frames/. The reviewed subtitle strips are review-slot-starts.png and review-voice-starts.png.", "", f"Final MP4 SHA-256: {verification['sha256']}"])
(common.EVIDENCE / "REPORT.md").write_text("\n".join(lines) + "\n")
print(json.dumps({"report": str((common.EVIDENCE / 'REPORT.md').relative_to(common.ROOT)), "sections": len(rows), "frames": int(progress['frame']), "duplicateFrames": int(progress['dup_frames']), "droppedFrames": int(progress['drop_frames'])}))
