import dataclasses
import importlib.metadata
import importlib.util
import json
import os
import sys
import time
from pathlib import Path

os.environ["OMP_NUM_THREADS"] = "2"
os.environ["OPENBLAS_NUM_THREADS"] = "2"
import ctranslate2
import soundfile as sf
from faster_whisper import WhisperModel

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
common.ASSETS.mkdir(parents=True, exist_ok=True)
common.EVIDENCE.mkdir(parents=True, exist_ok=True)
model_name = sys.argv[1] if len(sys.argv) > 1 else "small.en"
if model_name not in ["small.en", "medium.en"]:
    raise ValueError("Only the requested English Whisper models are permitted")
model_path = Path.home() / ".cache/huggingface/hub/models--Systran--faster-whisper-small.en/snapshots/d1d751a5f8271d482d14ca55d9e2deeebbae577f" if model_name == "small.en" else Path(json.loads((common.EVIDENCE / "medium-model.json").read_text())["path"])
supported = ctranslate2.get_supported_compute_types("cpu")
compute = "int8" if "int8" in supported else "float32"
started = time.monotonic()
model = WhisperModel(str(model_path), device="cpu", compute_type=compute, cpu_threads=2, num_workers=1, local_files_only=True)
audio, sample_rate = sf.read(common.EVIDENCE / "source-16k.wav", dtype="float32")
if sample_rate != 16000 or audio.ndim != 1:
    raise ValueError("Whisper input must be the original mono 16 kHz recording")
print(json.dumps({"status": "transcribing", "compute": compute, "samples": len(audio), "sampleRate": sample_rate}), flush=True)
segments, info = model.transcribe(audio, language="en", task="transcribe", beam_size=5, temperature=0, word_timestamps=True, condition_on_previous_text=False, vad_filter=True, vad_parameters={"min_silence_duration_ms": 250}, initial_prompt="Alkawari. Hausa. USDC. Base. Unichain. Reactive. Telegram. NFT. Daily cap.")
records = []
for segment in segments:
    item = dataclasses.asdict(segment)
    records.append(item)
    print(json.dumps({"start": segment.start, "end": segment.end, "text": segment.text}), flush=True)
    common.write_json(common.EVIDENCE / "transcript-partial.json", records)
words = [{**word, "id": index} for index, word in enumerate(word for segment in records for word in segment["words"])]
common.write_json(common.EVIDENCE / "transcript-raw.json", {"source": str(common.RECORDING.relative_to(common.ROOT)), "sourceSha256": common.sha256(common.RECORDING), "model": model_name, "modelPath": str(model_path), "modelSha256": common.sha256(model_path / "model.bin"), "engine": "faster-whisper", "version": importlib.metadata.version("faster-whisper"), "computeType": compute, "cpuThreads": 2, "language": info.language, "languageProbability": info.language_probability, "duration": info.duration, "durationAfterVAD": info.duration_after_vad, "wordTimestamps": True, "elapsedSeconds": time.monotonic() - started, "segments": records, "words": words, "text": " ".join(segment["text"].strip() for segment in records)})
print(json.dumps({"words": len(words), "elapsedSeconds": time.monotonic() - started}), flush=True)
