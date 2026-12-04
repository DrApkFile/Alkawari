import array
import hashlib
import json
import subprocess
import wave
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "video/assets"
SCRATCH = Path("/tmp/alkawari-screen-edit")
ASSETS.mkdir(parents=True, exist_ok=True)
SCRATCH.mkdir(parents=True, exist_ok=True)
SAMPLE_RATE = 48_000
DURATION = 130


def run(args):
    subprocess.run(args, check=True)


music = ROOT / "assets/music.mp3"
if not music.exists():
    music = ASSETS / "music-source.mp3"
run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-i", str(music), "-i", str(music), "-filter_complex", "[0:a]atrim=0:105.038344,asetpts=PTS-STARTPTS[a];[1:a]atrim=0:30.961656,asetpts=PTS-STARTPTS[b];[a][b]acrossfade=d=6:c1=tri:c2=tri,apad,atrim=0:130[bed]", "-map", "[bed]", "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le", str(ASSETS / "music-bed.wav")])
sounds = {"click": "anoisesrc=color=white:seed=8314:sample_rate=48000:duration=0.035,highpass=f=1400,lowpass=f=6500,afade=t=out:st=0:d=0.035,volume=0.09", "keydown": "aevalsrc=sin(2*PI*2300*t)*exp(-450*t):d=0.015:s=48000,volume=0.025"}
samples = {}
for name, expression in sounds.items():
    path = SCRATCH / f"{name}.wav"
    run(["ffmpeg", "-hide_banner", "-loglevel", "error", "-y", "-f", "lavfi", "-i", expression, "-ar", str(SAMPLE_RATE), "-ac", "2", "-c:a", "pcm_s16le", str(path)])
    with wave.open(str(path), "rb") as source:
        sample = array.array("h")
        sample.frombytes(source.readframes(source.getnframes()))
        samples[name] = sample
mix = array.array("h", [0]) * (SAMPLE_RATE * DURATION * 2)
events = []
shots = json.loads((ROOT / "evidence/demo-video/shots.json").read_text())["shots"]
for shot in shots:
    for event in shot["events"]:
        if event["editSeconds"] is None or event["type"] not in samples:
            continue
        start = shot["edit"]["start"] + event["editSeconds"]
        offset = round(start * SAMPLE_RATE) * 2
        for index, value in enumerate(samples[event["type"]]):
            position = offset + index
            if position < len(mix):
                mix[position] = max(-32768, min(32767, mix[position] + value))
        events.append({"type": event["type"], "time": start, "shot": shot["id"]})
with wave.open(str(ASSETS / "interaction-sfx.wav"), "wb") as output:
    output.setnchannels(2)
    output.setsampwidth(2)
    output.setframerate(SAMPLE_RATE)
    output.writeframes(mix.tobytes())
metadata = {"musicSourceSha256": hashlib.sha256(music.read_bytes()).hexdigest(), "musicSourceDuration": 105.038344, "musicRepeatCrossfadeSeconds": 6, "duration": DURATION, "sampleRate": SAMPLE_RATE, "musicGain": 0.12, "fadeInSeconds": 1, "fadeOutSeconds": 2, "sfxSynthesis": sounds, "events": events}
(ROOT / "evidence/demo-video/audio.json").write_text(json.dumps(metadata, indent=2) + "\n")
print(json.dumps({"duration": DURATION, "events": len(events), "sampleRate": SAMPLE_RATE}))
