import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location("voice_common", Path(__file__).with_name("voice-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
rows = json.loads((common.EVIDENCE / "generated-sections.json").read_text())
previous_end = 0
for row in rows:
    nominal = row["slotStart"] + 0.3
    start = min(nominal, row["slotEnd"] - row["duration"])
    if start < nominal - 1 - 0.00001 or start < previous_end - 0.00001:
        raise ValueError(f"Section {row['id']} cannot fit under the authorized pacing rules")
    row["start"] = round(start, 6)
    row["end"] = round(start + row["duration"], 6)
    row["shiftEarlierSeconds"] = round(nominal - start, 6)
    previous_end = row["end"]
    print(json.dumps({key: row[key] for key in ["id", "start", "duration", "end", "speed", "shiftEarlierSeconds"]}))
common.write_json(common.VOICE / "sections.json", rows)
(common.VOICE / "script.txt").write_text(common.SCRIPT.read_text())
