import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
source = json.loads((ROOT / "video/narration/sections.json").read_text())
rows = []
for section in source["sections"]:
    if section["id"] in [7, 8, 10]:
        continue
    row = dict(section)
    row["words"] = [dict(word) for word in section["words"]]
    if row["id"] == 2:
        words = [word for word in row["words"] if word["id"] >= 37]
        offset = 8.3 - words[0]["start"]
        for word in words:
            word["start"] += offset
            word["end"] += offset
        row.update(words=words, sourceCutStart=9.38, sourceSpeechStart=9.38, roomToneBefore=0, clipStart=8.3, speechStart=8.3, actualText=" ".join(word["word"] for word in words), note="Cut unsupported comparison and conjunction at a word boundary; audition the join before final delivery")
        row["duration"] = row["sourceCutEnd"] - row["sourceCutStart"]
        row["reference"] = row["actualText"]
        row["clipEnd"] = row["clipStart"] + row["duration"]
        row["faceStartFrame"] = round(row["clipStart"] * 30)
        row["faceEndFrame"] = math.ceil(row["clipEnd"] * 30)
    if row["id"] == 9:
        for field in ["slotStart", "slotEnd", "nominalSpeechStart", "speechStart", "clipStart", "clipEnd"]:
            row[field] += 10
        row["faceStartFrame"] += 300
        row["faceEndFrame"] += 300
        for word in row["words"]:
            word["start"] += 10
            word["end"] += 10
    rows.append(row)
result = {"source": source["source"], "sourceSha256": source["sourceSha256"], "duration": 140, "reuse": rows, "pending": [{"id": "goals", "slotStart": 90, "slotEnd": 120, "nominalSpeechStart": 90.3, "source": "assets/mine-update.mp4", "take": 1}, {"id": "closing", "slotStart": 132, "slotEnd": 140, "nominalSpeechStart": 132.3, "source": "assets/mine-update.mp4", "take": 2}], "syntheticVoiceAllowed": False, "finalCaptions": "Generate from actual final placed word timings; never subtitle the pending script as if spoken"}
(ROOT / "video/update/narration-map.json").write_text(json.dumps(result, indent=2) + "\n")
print("Saved real narration reuse map; new words and audio remain pending")
