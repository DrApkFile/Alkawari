import importlib.util
import json
import re
import subprocess
from pathlib import Path

import numpy as np
import soundfile as sf

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
manifest = json.loads((common.ASSETS / "sections.json").read_text())
if manifest["sourceKind"] != "real recording" or common.sha256(common.RECORDING) != manifest["sourceSha256"]:
    raise ValueError("The only permitted voice source is the original mine.mp4 recording")
rows = manifest["sections"]
count = common.RATE * common.DURATION
voice = np.zeros((count, 2), dtype=np.float32)
processing = []
for row in rows:
    path = common.ROOT / row["audio"]
    path.parent.mkdir(parents=True, exist_ok=True)
    length = row["sourceCutEnd"] - row["sourceCutStart"]
    final_length = length / row["tempo"]
    tempo_filter = f",atempo={row['tempo']}" if row["tempo"] > 1.000001 else ""
    expected_samples = round(row["clipEnd"] * common.RATE) - round(row["clipStart"] * common.RATE)
    filters = f"highpass=f=80:p=1{tempo_filter},afade=t=in:d=0.03,afade=t=out:st={max(0, final_length - 0.03)}:d=0.03,pan=stereo|c0=c0|c1=c0,aresample=48000,apad,atrim=end_sample={expected_samples}"
    subprocess.run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-ss", str(row["sourceCutStart"]), "-t", str(length), "-i", str(common.RECORDING), "-map", "0:a:0", "-vn", "-af", filters, "-c:a", "flac", "-sample_fmt", "s32", str(path)], check=True)
    samples, rate = sf.read(path, dtype="float32", always_2d=True)
    offset = round(row["clipStart"] * common.RATE)
    if rate != common.RATE or offset + len(samples) > count:
        raise ValueError("A real-voice section exceeds the fixed delivery timeline")
    voice[offset:offset + len(samples)] += samples
    processing.append({"section": row["id"], "path": row["audio"], "samples": len(samples), "sha256": common.sha256(path), "sourceStart": row["sourceCutStart"], "sourceEnd": row["sourceCutEnd"], "tempo": row["tempo"], "filter": filters})
raw = common.ASSETS / "voice-raw.wav"
sf.write(raw, voice, common.RATE, subtype="PCM_24")


def measure(path, name):
    run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-i", str(path), "-vn", "-af", "loudnorm=I=-16:TP=-2:LRA=11:print_format=json", "-f", "null", "-"], capture_output=True, text=True, check=True)
    (common.EVIDENCE / name).write_text(run.stderr)
    return json.loads(re.search(r"\{\s*\"input_i\".*?\}", run.stderr, re.S)[0])


before = measure(raw, "voice-loudness-before.log")
normalizer = f"loudnorm=I=-16:TP=-2:LRA=11:measured_I={before['input_i']}:measured_TP={before['input_tp']}:measured_LRA={before['input_lra']}:measured_thresh={before['input_thresh']}:offset={before['target_offset']}:linear=true:print_format=json"
target = common.ASSETS / "voice.wav"
run = subprocess.run(["ffmpeg", "-hide_banner", "-nostats", "-y", "-i", str(raw), "-af", normalizer, "-ar", str(common.RATE), "-c:a", "pcm_s24le", str(target)], capture_output=True, text=True, check=True)
(common.EVIDENCE / "voice-normalization.log").write_text(run.stderr)
voice, rate = sf.read(target, dtype="float32", always_2d=True)
if len(voice) != count or rate != common.RATE:
    raise ValueError("Voice normalization changed the fixed duration")
energy = np.sqrt(np.mean(voice.reshape(-1, 960, 2) ** 2, axis=(1, 2)))
intervals = []
for index in np.flatnonzero(energy > 10 ** (-42 / 20)):
    start, end = index * 0.02, (index + 1) * 0.02
    if intervals and start - intervals[-1][1] < 0.2:
        intervals[-1][1] = end
    else:
        intervals.append([start, end])
gain = np.full(count, 0.1, dtype=np.float32)
duck = 10 ** (-28 / 20)
for start, end in intervals:
    left, right = max(0, round((start - 0.08) * common.RATE)), min(count, round((end + 0.4) * common.RATE))
    times = np.arange(left, right) / common.RATE
    envelope = np.where(times < start, 0.1 + (duck - 0.1) * np.clip((times - start + 0.08) / 0.08, 0, 1), np.where(times <= end, duck, duck + (0.1 - duck) * np.clip((times - end) / 0.4, 0, 1)))
    gain[left:right] = np.minimum(gain[left:right], envelope)
bed, bed_rate = sf.read(common.ROOT / "video/assets/music-bed.wav", dtype="float32", always_2d=True)
sfx, sfx_rate = sf.read(common.ROOT / "video/assets/interaction-sfx.wav", dtype="float32", always_2d=True)
if len(bed) != count or len(sfx) != count or bed_rate != common.RATE or sfx_rate != common.RATE:
    raise ValueError("The original music and interaction stems do not fit the film")
if common.sha256(common.ROOT / "assets/music.mp3") != common.sha256(common.ROOT / "video/assets/music-source.mp3"):
    raise ValueError("The saved music bed has a different source")
fade = np.minimum(np.clip(np.arange(count) / common.RATE, 0, 1), np.clip((130 - np.arange(count) / common.RATE) / 2, 0, 1))
bed *= (gain * fade)[:, None]
sfx *= 0.75
mix = voice + bed + sfx
peak = float(np.max(np.abs(mix)))
if peak >= 0.99:
    raise ValueError("The mix exceeds its reserved peak headroom")
for name, samples in [("music-ducked.wav", bed), ("sfx.wav", sfx), ("mix.wav", mix)]:
    sf.write(common.ASSETS / name, samples, common.RATE, subtype="PCM_24")
after = measure(target, "voice-loudness-after.log")
common.write_json(common.EVIDENCE / "audio.json", {"sourceKind": "real recording", "source": manifest["source"], "sourceSha256": manifest["sourceSha256"], "duration": common.DURATION, "sampleRate": common.RATE, "highPassHz": 80, "highPassPoles": 1, "noiseReduction": "None", "edgeFadeSeconds": 0.03, "voiceMeasuredLUFS": float(after["input_i"]), "musicBaseDB": -20, "musicDuckedDB": -28, "duckReleaseSeconds": 0.4, "sfxGain": 0.75, "peakDBFS": 20 * float(np.log10(peak)), "sections": processing, "speechIntervals": intervals})
print(json.dumps({"source": manifest["source"], "voiceLUFS": after["input_i"], "sections": len(rows), "peakDBFS": 20 * float(np.log10(peak))}))
