import importlib.util
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
RATE = 48_000
FRAMES = RATE * 130
rows = json.loads((common.VOICE / "sections.json").read_text())
voice = np.zeros((FRAMES, 2), dtype=np.float32)


def loudness(path, name):
    run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-af", "loudnorm=I=-16:TP=-2:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True)
    (common.EVIDENCE / name).write_text(run.stderr)
    return json.loads(re.search(r"\{\s*\"input_i\".*?\}", run.stderr, re.S)[0])


for row in rows:
    path = common.VOICE / f"section-{row['id']:02}.wav"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(common.ROOT / row["audio"]), "-af", "pan=stereo|c0=c0|c1=c0", "-ar", str(RATE), "-c:a", "pcm_s16le", str(path)], check=True)
    audio, rate = sf.read(path, dtype="float32", always_2d=True)
    offset = round(row["start"] * RATE)
    if rate != RATE or offset + len(audio) > FRAMES:
        raise ValueError("Voice section exceeds the fixed timeline")
    voice[offset:offset + len(audio)] += audio
raw = common.VOICE / "voice-unnormalized.wav"
sf.write(raw, voice, RATE, subtype="PCM_24")
measured = loudness(raw, "voice-loudness-before.log")
parameters = f"loudnorm=I=-16:TP=-2:LRA=11:measured_I={measured['input_i']}:measured_TP={measured['input_tp']}:measured_LRA={measured['input_lra']}:measured_thresh={measured['input_thresh']}:offset={measured['target_offset']}:linear=true:print_format=json"
normalized = common.VOICE / "voice.wav"
run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", "-i", str(raw), "-af", parameters, "-ar", str(RATE), "-c:a", "pcm_s24le", str(normalized)], capture_output=True, text=True, check=True)
(common.EVIDENCE / "voice-normalization.log").write_text(run.stderr)
voice, rate = sf.read(normalized, dtype="float32", always_2d=True)
if len(voice) != FRAMES or rate != RATE:
    raise ValueError("Normalization changed the voice timeline")
window = 960
energy = np.sqrt(np.mean(voice.reshape(-1, window, 2) ** 2, axis=(1, 2)))
active = energy > 10 ** (-42 / 20)
indices = np.flatnonzero(active)
intervals = []
for index in indices:
    start, end = index * window / RATE, (index + 1) * window / RATE
    if intervals and start - intervals[-1][1] < 0.2:
        intervals[-1][1] = end
    else:
        intervals.append([start, end])
gain = np.full(FRAMES, 0.1, dtype=np.float32)
duck = 10 ** (-28 / 20)
for start, end in intervals:
    left, right = max(0, round((start - 0.08) * RATE)), min(FRAMES, round((end + 0.4) * RATE))
    times = np.arange(left, right) / RATE
    envelope = np.where(times < start, 0.1 + (duck - 0.1) * np.clip((times - start + 0.08) / 0.08, 0, 1), np.where(times <= end, duck, duck + (0.1 - duck) * np.clip((times - end) / 0.4, 0, 1)))
    gain[left:right] = np.minimum(gain[left:right], envelope)
bed, bed_rate = sf.read(common.ROOT / "video/assets/music-bed.wav", dtype="float32", always_2d=True)
sfx, sfx_rate = sf.read(common.ROOT / "video/assets/interaction-sfx.wav", dtype="float32", always_2d=True)
if len(bed) != FRAMES or len(sfx) != FRAMES or bed_rate != RATE or sfx_rate != RATE:
    raise ValueError("Source music or SFX does not match the locked timeline")
if common.sha256(common.MUSIC) != common.sha256(common.ROOT / "video/assets/music-source.mp3"):
    raise ValueError("The saved music bed is from a different source")
fade = np.minimum(np.clip(np.arange(FRAMES) / RATE, 0, 1), np.clip((130 - np.arange(FRAMES) / RATE) / 2, 0, 1))
bed *= (gain * fade)[:, None]
sfx *= 0.75
mix = voice + bed + sfx
peak = float(np.max(np.abs(mix)))
if peak >= 0.99:
    raise ValueError("Mix exceeds the reserved peak headroom")
for name, audio in [("music-ducked.wav", bed), ("sfx.wav", sfx), ("mix.wav", mix)]:
    sf.write(common.VOICE / name, audio, RATE, subtype="PCM_24")
after = loudness(normalized, "voice-loudness-after.log")
final = loudness(common.VOICE / "mix.wav", "mix-loudness.log")
common.write_json(common.EVIDENCE / "mix.json", {"duration": 130, "sampleRate": RATE, "voiceTargetLUFS": -16, "voiceMeasuredLUFS": float(after["input_i"]), "mixMeasuredLUFS": float(final["input_i"]), "musicBaseDB": -20, "musicDuckedDB": -28, "duckAttackSeconds": 0.08, "duckReleaseSeconds": 0.4, "speechThresholdDBFS": -42, "speechIntervals": intervals, "sfxGain": 0.75, "peakDBFS": 20 * float(np.log10(peak)), "sourceMusicSha256": common.sha256(common.MUSIC)})
print(json.dumps({"voiceLUFS": after["input_i"], "mixLUFS": final["input_i"], "peakDBFS": 20 * float(np.log10(peak))}))
