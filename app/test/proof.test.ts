import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { cellParts, PROOF } from "../src/lib/proof.ts";
import { provenLiveClaims, runSection, slug, TX_HASH } from "../../scripts/proof/parse.ts";

const root = new URL("../../", import.meta.url);
const spikes = readFileSync(new URL("briefing/REALITY_SPIKES.md", root), "utf8");
const claims = readFileSync(new URL("CLAIMS.md", root), "utf8");
const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");

describe("/proof evidence file", () => {
  it("was generated from the current REALITY_SPIKES.md and CLAIMS.md (rerun scripts/build-proof.ts if this fails)", () => {
    expect(PROOF.sources).toEqual({ "briefing/REALITY_SPIKES.md": sha256(spikes), "CLAIMS.md": sha256(claims) });
  });

  it("lists every PROVEN (live) claim that links a REALITY_SPIKES section, and no other claim", () => {
    const expected = provenLiveClaims(claims).map((claim) => claim.id).sort();
    expect(PROOF.runs.flatMap((run) => run.claims.map((claim) => claim.id)).sort()).toEqual(expected);
  });

  it("holds only tx hashes that appear in REALITY_SPIKES.md, each with the chain its receipt was found on", () => {
    const inSource = new Set([...spikes.matchAll(TX_HASH)].map((match) => match[0].toLowerCase()));
    const txs = PROOF.runs.flatMap((run) => run.lines.flatMap((line) => line.txs));
    expect(txs.length).toBeGreaterThan(0);
    for (const tx of txs) {
      expect(inSource.has(tx.hash.toLowerCase())).toBe(true);
      expect(tx.chainId === null).toBe(tx.blockNumber === null);
    }
  });
});

describe("proof parsing", () => {
  it("slugs headings the way GitHub anchors them", () => {
    expect(slug("Leash run 1 (2026-11-27)")).toBe("leash-run-1-2026-11-27");
  });

  it("reads a section's table rows with their hashes and stops at the next heading", () => {
    const markdown = ["#### Run A (2026-01-01)", "| # | Tx |", "|---|---|", `| 1 | \`0x${"a".repeat(64)}\` |`, "#### Run B", `| 2 | 0x${"b".repeat(64)} |`].join("\n");
    const section = runSection(markdown, "run-a-2026-01-01");
    expect(section?.header).toEqual(["#", "Tx"]);
    expect(section?.lines).toEqual([{ kind: "table", cells: ["1", `\`0x${"a".repeat(64)}\``], hashes: [`0x${"a".repeat(64)}`] }]);
  });

  it("splits a cell into text and transaction parts", () => {
    const hash = `0x${"c".repeat(64)}`;
    const tx = { hash, chainId: 84532, chainName: "Base Sepolia", blockNumber: "1", status: "success" as const };
    expect(cellParts(`paid in ${hash} ok`, [tx])).toEqual([{ kind: "text", text: "paid in " }, { kind: "tx", tx }, { kind: "text", text: " ok" }]);
  });
});
