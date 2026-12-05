import copy
import importlib.util
import json
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
rows = json.loads((common.ASSETS / "matched-sections.json").read_text())
raw = json.loads((common.EVIDENCE / "transcript-raw.json").read_text())
silences = json.loads((common.EVIDENCE / "silences.json").read_text())["intervals"]
boundaries = []
for left, right in zip(rows, rows[1:]):
    start, end = left["sourceSpeechEnd"], right["sourceSpeechStart"]
    if end < start:
        raise ValueError("Whisper word intervals overlap at a proposed section cut")
    choices = [(max(start, quiet["start"]), min(end, quiet["end"])) for quiet in silences if min(end, quiet["end"]) > max(start, quiet["start"])]
    quiet = max(choices, key=lambda span: span[1] - span[0]) if choices else (start, end)
    boundaries.append({"left": left["id"], "right": right["id"], "wordGap": [start, end], "cut": sum(quiet) / 2, "detectedSilence": list(quiet) if choices else None})
previous_end = 0
for index, row in enumerate(rows):
    before = boundaries[index - 1]["cut"] if index else 0
    after = boundaries[index]["cut"] if index < len(boundaries) else raw["duration"]
    cut_start = max(before, row["sourceSpeechStart"] - 0.15)
    cut_end = min(after, row["sourceSpeechEnd"] + 0.15)
    lead = row["sourceSpeechStart"] - cut_start
    speech_and_tail = cut_end - row["sourceSpeechStart"]
    nominal = row["slotStart"] + 0.3
    earlier_needed = max(0, nominal + speech_and_tail - row["slotEnd"])
    earlier_available = min(1, max(0, nominal - lead - previous_end))
    earlier = min(earlier_needed, earlier_available)
    speech_start = nominal - earlier
    tempo = max(1, speech_and_tail / (row["slotEnd"] - speech_start))
    if tempo > 1.080001:
        raise ValueError(f"Section {row['id']} cannot fit without exceeding the allowed voice speed")
    clip_start = speech_start - lead / tempo
    clip_end = speech_start + speech_and_tail / tempo
    if clip_start < previous_end - 0.000001 or clip_end > row["slotEnd"] + 0.000001:
        raise ValueError("Placed recording sections overlap or exceed their slots")
    placed = []
    for source_word in row["words"]:
        word = copy.deepcopy(source_word)
        word["sourceStart"], word["sourceEnd"] = word["start"], word["end"]
        word["start"] = clip_start + (word["sourceStart"] - cut_start) / tempo
        word["end"] = clip_start + (word["sourceEnd"] - cut_start) / tempo
        placed.append(word)
    row.update({"sourceCutStart": cut_start, "sourceCutEnd": cut_end, "roomToneBefore": lead, "roomToneAfter": cut_end - row["sourceSpeechEnd"], "nominalSpeechStart": nominal, "speechStart": speech_start, "clipStart": clip_start, "clipEnd": clip_end, "duration": clip_end - clip_start, "tempo": tempo, "earlierSeconds": earlier, "words": placed, "audio": f"video/narration/sections/section-{row['id']:02}.flac", "faceStartFrame": round(clip_start * 30), "faceEndFrame": round(clip_end * 30)})
    previous_end = clip_end
    print(json.dumps({key: row[key] for key in ["id", "clipStart", "speechStart", "clipEnd", "duration", "tempo", "earlierSeconds", "roomToneBefore", "roomToneAfter"]}))
for left, right in zip(rows, rows[1:]):
    if left["sourceCutEnd"] > right["sourceCutStart"] + 0.000001:
        raise ValueError("A source audio interval was reused")
common.write_json(common.ASSETS / "sections.json", {"sourceKind": "real recording", "source": str(common.RECORDING.relative_to(common.ROOT)), "sourceSha256": raw["sourceSha256"], "sections": rows, "boundaries": boundaries, "omittedSections": [], "outOfOrderSections": []})
