import importlib.util
import json
import re
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
raw = json.loads((common.EVIDENCE / "transcript-raw.json").read_text())
decisions = json.loads((common.ASSETS / "corrections.json").read_text())
patches = {patch["ids"][0]: patch for patch in decisions["replacements"]}
words, changes, consumed = [], [], set()
small = json.loads((common.EVIDENCE / "small-transcript-raw.json").read_text())
repairs = {repair["targetId"]: repair for repair in decisions.get("timingRepairs", [])}
proper = {name.lower(): name for name in ["Alkawari", "USDC", "Unichain", "Reactive", "Telegram", "NFT", "Base"]}
for word in raw["words"]:
    if word["id"] in consumed:
        continue
    item = {**word, "sourceWordIds": [word["id"]], "word": word["word"].strip()}
    patch = patches.get(word["id"])
    if patch is not None:
        source = [raw["words"][index] for index in patch["ids"]]
        if [entry["word"].strip() for entry in source] != patch["expected"] or patch["ids"] != list(range(patch["ids"][0], patch["ids"][-1] + 1)):
            raise ValueError("A transcript correction no longer matches the raw Whisper tokens")
        item.update({"word": patch["text"], "start": source[0]["start"], "end": source[-1]["end"], "sourceWordIds": patch["ids"]})
        consumed.update(patch["ids"])
        changes.append({"ids": patch["ids"], "before": " ".join(entry["word"].strip() for entry in source), "after": patch["text"], "reason": patch["reason"]})
    before = item["word"]
    item["word"] = re.sub(r"\b(?:Kenne|Kenny|Kene)\b", decisions["nameSpelling"], before, flags=re.I)
    if item["word"] != before:
        changes.append({"ids": item["sourceWordIds"], "before": before, "after": item["word"], "reason": decisions["nameSource"]})
    for name, spelling in proper.items():
        item["word"] = re.sub(r"\b" + re.escape(name) + r"\b", spelling, item["word"], flags=re.I)
    if item["id"] in repairs:
        repair = repairs[item["id"]]
        source_word = small["words"][repair["smallId"]]
        item.update({"start": source_word["start"], "end": source_word["end"], "timingSource": {"model": "small.en", "wordId": source_word["id"], "reason": repair["reason"]}})
    item["probabilitySource"] = "Original ASR token, before display-word corrections"
    words.append(item)
source_ids = [index for word in words for index in word["sourceWordIds"]]
if sorted(source_ids) != list(range(len(raw["words"]))) or len(source_ids) != len(set(source_ids)):
    raise ValueError("A correction dropped or reused a source token")
common.write_json(common.EVIDENCE / "transcript-corrected.json", {"source": raw["source"], "sourceSha256": raw["sourceSha256"], "model": raw["model"], "words": words, "text": " ".join(word["word"] for word in words), "corrections": changes, "timingMethod": "Whisper word intervals; merged corrections retain the full original token interval"})
print(json.dumps({"words": len(words), "corrections": changes}, ensure_ascii=False))
