import difflib
import importlib.util
import json
import re
from pathlib import Path

spec = importlib.util.spec_from_file_location("real_common", Path(__file__).with_name("real-common.py"))
common = importlib.util.module_from_spec(spec)
spec.loader.exec_module(common)
data = json.loads((common.EVIDENCE / "transcript-corrected.json").read_text())
words = data["words"]
references = common.script_sections()
aliases = {"1": "one", "2": "two", "3": "three", "180": "hundredandeighty"}


def tokens(text):
    return [aliases.get(token, token) for token in (common.normalize(value) for value in re.findall(r"[\w']+", text)) if token]


actual, actual_word_ids = [], []
for index, word in enumerate(words):
    for token in tokens(word["word"]):
        actual.append(token)
        actual_word_ids.append(index)
reference_tokens, reference_ranges = [], []
independent = []
for row in references:
    expected = tokens(row["reference"])
    reference_ranges.append((len(reference_tokens), len(reference_tokens) + len(expected)))
    reference_tokens.extend(expected)
    anchor = difflib.SequenceMatcher(None, expected, actual, autojunk=False).find_longest_match()
    independent.append({"section": row["id"], "matchingTokens": anchor.size, "wordIndex": actual_word_ids[anchor.b] if anchor.size else None})
matcher = difflib.SequenceMatcher(None, reference_tokens, actual, autojunk=False)
mapped = {}
for block in matcher.get_matching_blocks():
    for offset in range(block.size):
        mapped[block.a + offset] = actual_word_ids[block.b + offset]
starts, matches = [], []
for row, (start, end) in zip(references, reference_ranges):
    anchors = [(index, mapped[index]) for index in range(start, end) if index in mapped]
    coverage = len(anchors) / (end - start)
    if not anchors or coverage < 0.4:
        matches.append({**row, "matched": False, "coverage": coverage})
        continue
    first = anchors[0][1] - (anchors[0][0] - start)
    first = max(0, first)
    starts.append(first)
    matches.append({**row, "matched": True, "coverage": coverage, "firstWordIndex": first})
common.write_json(common.EVIDENCE / "matching-diagnostics.json", {"independentAnchors": independent, "sections": matches, "referenceRatio": matcher.ratio()})
if len(starts) != len(references) or any(a >= b for a, b in zip(starts, starts[1:])):
    raise ValueError("Some sections are missing or out of order; inspect matching-diagnostics.json before choosing only verified matches")
starts[0] = 0
rows = []
for index, row in enumerate(matches):
    left = starts[index]
    right = starts[index + 1] if index + 1 < len(starts) else len(words)
    selected = words[left:right]
    rows.append({**row, "words": selected, "actualText": " ".join(word["word"] for word in selected), "sourceSpeechStart": selected[0]["start"], "sourceSpeechEnd": selected[-1]["end"]})
common.write_json(common.ASSETS / "matched-sections.json", rows)
for row in rows:
    print(json.dumps({"id": row["id"], "start": row["sourceSpeechStart"], "end": row["sourceSpeechEnd"], "coverage": row["coverage"], "text": row["actualText"]}, ensure_ascii=False))
