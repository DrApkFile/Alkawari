import hashlib
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
VOICE = ROOT / "video/voiceover"
EVIDENCE = ROOT / "evidence/voiceover"
CACHE = Path.home() / ".cache/hyperframes/tts"
MODEL = CACHE / "models/kokoro-v1.0.onnx"
VOICES = CACHE / "voices/voices-v1.0.bin"
SCRIPT = ROOT / "assets/alkawari-teleprompter.txt" if (ROOT / "assets/alkawari-teleprompter.txt").is_file() else VOICE / "script.txt"
MUSIC = ROOT / "assets/music.mp3" if (ROOT / "assets/music.mp3").is_file() else ROOT / "video/assets/music-source.mp3"
PRONUNCIATIONS = {"Alkawari": "ælkəwˈɑːɹi", "USDC": "jˈuː ˈɛs dˈiː sˈiː", "Unichain": "jˈuːniːtʃeɪn", "daily cap": "dˈeɪli kˈæp"}


def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n")


def sections():
    text = SCRIPT.read_text()
    matches = list(re.finditer(r"\[(\d+):(\d{2})\]", text))
    rows = []
    for index, match in enumerate(matches):
        start = int(match[1]) * 60 + int(match[2])
        end = int(matches[index + 1][1]) * 60 + int(matches[index + 1][2]) if index + 1 < len(matches) else 130
        body = text[match.end():matches[index + 1].start() if index + 1 < len(matches) else len(text)]
        body = re.sub(r"\[END[^\]]*\]|\(pause\)", "", body).strip()
        lines = [line.strip() for line in body.splitlines() if line.strip()]
        rows.append({"id": index + 1, "slotStart": start, "slotEnd": end, "text": " ".join(lines), "lines": lines})
    if [row["slotStart"] for row in rows] != [0, 8, 18, 36, 48, 64, 90, 100, 110, 122]:
        raise ValueError("Unexpected script sections")
    return rows


def phonemize(tokenizer, text):
    pieces = re.split("(" + "|".join(re.escape(word) for word in PRONUNCIATIONS) + ")", text)
    result = " ".join(PRONUNCIATIONS[piece] if piece in PRONUNCIATIONS else tokenizer.phonemize(piece, "en-us") for piece in pieces if piece.strip())
    if any(char not in tokenizer.vocab for char in result):
        raise ValueError("Unsupported pronunciation symbol")
    return result


def sha256(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()
