import json
import os
from pathlib import Path

os.environ["HF_HUB_DISABLE_XET"] = "1"
from huggingface_hub import snapshot_download

destination = snapshot_download("Systran/faster-whisper-medium.en", allow_patterns=["config.json", "model.bin", "tokenizer.json", "vocabulary.*", "preprocessor_config.json"], max_workers=1)
result = {"repo": "Systran/faster-whisper-medium.en", "path": destination, "revision": Path(destination).name}
Path("evidence/narration/medium-model.json").write_text(json.dumps(result, indent=2) + "\n")
print(json.dumps(result))
