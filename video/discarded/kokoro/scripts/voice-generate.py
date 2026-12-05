import importlib.util
import json
import sys
import time
from pathlib import Path

import onnxruntime as ort
import soundfile as sf
from kokoro_onnx import Kokoro

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
common.VOICE.mkdir(parents=True, exist_ok=True)
common.EVIDENCE.mkdir(parents=True, exist_ok=True)
options = ort.SessionOptions()
options.intra_op_num_threads = 2
options.inter_op_num_threads = 1
session = ort.InferenceSession(str(common.MODEL), sess_options=options, providers=["CPUExecutionProvider"])
model = Kokoro.from_session(session, str(common.VOICES))
rows = common.sections()
mode = sys.argv[1]
chosen = sys.argv[2] if len(sys.argv) > 2 else None
tasks = [(rows[0], voice, 1.0) for voice in ["af_heart", "af_nova", "am_michael"]] if mode == "audition" else [(row, chosen, 1.0) for row in rows]
records = []


def generate(row, voice, speed, folder):
    path = common.VOICE / folder / f"section-{row['id']:02}-{voice}-{speed:.2f}.wav"
    path.parent.mkdir(parents=True, exist_ok=True)
    phonemes = common.phonemize(model.tokenizer, row["text"])
    batches = model._split_phonemes(phonemes)
    if any(len(batch) >= 510 for batch in batches):
        raise ValueError("Phoneme batch could truncate words")
    if path.exists():
        audio, rate = sf.read(path, dtype="float32")
    else:
        started = time.monotonic()
        audio, rate = model.create(phonemes, voice=voice, speed=speed, lang="en-us", is_phonemes=True)
        sf.write(path, audio, rate, subtype="PCM_16")
        print(json.dumps({"id": row["id"], "voice": voice, "speed": speed, "seconds": len(audio) / rate, "generationSeconds": time.monotonic() - started}), flush=True)
    record = {**row, "voice": voice, "speed": speed, "duration": len(audio) / rate, "sampleRate": rate, "audio": str(path.relative_to(common.ROOT)), "phonemes": phonemes, "sha256": common.sha256(path), "nativeWordTimestamps": False}
    with (common.EVIDENCE / "generation-attempts.jsonl").open("a") as output:
        output.write(json.dumps(record, ensure_ascii=False) + "\n")
    return record


for row, voice, speed in tasks:
    record = generate(row, voice, speed, "auditions" if mode == "audition" else "takes")
    if mode != "audition" and record["duration"] > row["slotEnd"] - row["slotStart"] - 0.3:
        for retry_speed in [1.05, 1.1]:
            record = generate(row, voice, retry_speed, "takes")
            if record["duration"] <= row["slotEnd"] - row["slotStart"] - 0.3:
                break
    records.append(record)
common.write_json(common.EVIDENCE / ("auditions.json" if mode == "audition" else "generated-sections.json"), records)
common.write_json(common.EVIDENCE / "kokoro-installation.json", {"python": sys.executable, "model": str(common.MODEL), "voices": str(common.VOICES), "modelSha256": common.sha256(common.MODEL), "voiceSetSha256": common.sha256(common.VOICES), "provider": "CPUExecutionProvider", "threads": 2, "pronunciations": common.PRONUNCIATIONS, "nativeWordTimestamps": False})
