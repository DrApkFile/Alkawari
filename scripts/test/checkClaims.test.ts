import { describe, expect, it } from "vitest";
import { checkUnit, evidenceTargets, jsxText, numbersIn, parseClaims, proseUnits } from "../claims/parse.ts";

const CLAIMS = [
  "| ID | Claim | Status | Evidence | Establishes | Does not establish |",
  "|---|---|---|---|---|---|",
  "| C2 | 5/5 in-scope items on B5 (n=30) | PROVEN (benchmark v2) | `evidence/benchmark/run-001-b5.json` | 102,400 calls | — |",
  "| C4 | Every demo rule ran | NOT PROVEN | evidence/loops.csv | — | — |",
  "| C8 | A payment of 0.5 USDC | PROVEN (live) | [Leash run 1](briefing/REALITY_SPIKES.md#leash-run-1-2026-11-27) | 0xa422b7e4…29bd | — |",
].join("\n");
const claims = parseClaims(CLAIMS);
const allowed = [{ phrase: "60-second", why: "time budget" }];

describe("check-claims", () => {
  it("passes a sentence whose numbers all appear in the PROVEN claim it cites", () => {
    expect(checkUnit("The planner got 5/5 in scope out of 30 ([C2](CLAIMS.md)).", claims, allowed)).toEqual([]);
  });

  it("fails a number with no claim cited", () => {
    expect(checkUnit("It is 99% accurate.", claims, allowed)).toEqual(["has numbers (99) but cites no claim"]);
  });

  it("fails a number the cited claim does not contain", () => {
    expect(checkUnit("It got 6/5 (C2).", claims, allowed)).toEqual(["has numbers not found in C2: 6"]);
  });

  it("fails a citation of a claim that is not PROVEN or not listed, even without numbers", () => {
    expect(checkUnit("Every demo rule ran (C4).", claims, allowed)).toEqual(["cites C4, which is NOT PROVEN, not PROVEN"]);
    expect(checkUnit("See C99.", claims, allowed)).toEqual(["cites C99, which is not in CLAIMS.md"]);
  });

  it("ignores IDs, hex, URLs, link targets, allowed phrases and code spans that start with a letter", () => {
    expect(numbersIn("D40 K18 B5 EIP-6780 0xa422b7e4…29bd [x](a/b2.md) https://x.y/9 `run-001.json` the 60-second check", allowed)).toEqual([]);
  });

  it("still counts a number written inside a code span that starts with a digit", () => {
    expect(numbersIn("`5/5`", allowed)).toEqual(["5", "5"]);
  });

  it("treats 102,400 and 102400 as the same number", () => {
    expect(checkUnit("Calls: 102400 (C2).", claims, allowed)).toEqual([]);
  });

  it("splits markdown into paragraphs, list items and table rows, and skips fenced code", () => {
    const units = proseUnits("# T\n\nline one\ncontinues\n\n- item 7\n1. step\n| a | 3 |\n```\ncode 42\n```\n");
    expect(units).toEqual(["# T", "line one continues", "item 7", "step", "| a | 3 |"]);
  });

  it("finds evidence paths in links and code spans, never URLs", () => {
    expect(evidenceTargets("[r](briefing/REALITY_SPIKES.md#x) `bash contracts/script/mutants.sh` `test/invariant/*` [u](https://a.b)")).toEqual([
      "briefing/REALITY_SPIKES.md#x",
      "contracts/script/mutants.sh",
    ]);
  });

  it("reads the static text of a JSX page", () => {
    expect(jsxText("<p>Runs on 3 chains {x} at {y}</p><h1>Proof</h1>")).toEqual(["Runs on 3 chains", "at", "Proof"]);
  });
});
