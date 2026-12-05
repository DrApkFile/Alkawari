import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
ASSETS = ROOT / "video/narration"
EVIDENCE = ROOT / "evidence/narration"
RECORDING = ROOT / "assets/mine.mp4"
SCREEN = ROOT / "video/out/alkawari-screen-2m10.mp4"
SCRIPT = ROOT / "assets/alkawari-teleprompter.txt"
OUTPUT = ROOT / "video/out/alkawari-demo-final.mp4"
RATE = 48_000
DURATION = 130


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def sha256(path):
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def script_sections():
    text = SCRIPT.read_text()
    markers = list(re.finditer(r"\[(\d+):(\d{2})\]", text))
    rows = []
    for index, marker in enumerate(markers):
        start = int(marker[1]) * 60 + int(marker[2])
        end = int(markers[index + 1][1]) * 60 + int(markers[index + 1][2]) if index + 1 < len(markers) else DURATION
        body = text[marker.end():markers[index + 1].start() if index + 1 < len(markers) else len(text)]
        body = re.sub(r"\[END[^\]]*\]|\(pause\)", "", body).strip()
        rows.append({"id": index + 1, "slotStart": start, "slotEnd": end, "reference": " ".join(body.split())})
    if [row["slotStart"] for row in rows] != [0, 8, 18, 36, 48, 64, 90, 100, 110, 122]:
        raise ValueError("Unexpected reference sections")
    return rows


def normalize(word):
    return re.sub(r"[^a-z0-9]", "", word.lower())
