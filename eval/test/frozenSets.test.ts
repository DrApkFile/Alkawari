import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { FrozenSetRefused, loadFrozenSet, MANIFEST_PATH, sha256File, type Manifest } from "../lib/frozenSets.ts";

const SETS = ["b1", "b2", "b3a", "b3b"] as const;

function frozenRepo(): string {
  const root = mkdtempSync(join(tmpdir(), "alkawari-frozen-"));
  mkdirSync(join(root, "eval/sets"), { recursive: true });
  mkdirSync(join(root, "eval/labels"), { recursive: true });
  mkdirSync(join(root, "evidence/benchmark"), { recursive: true });
  for (const name of SETS) writeFileSync(join(root, `eval/sets/${name}.json`), JSON.stringify({ set: name, items: [{ id: `${name}-01`, text: "x" }] }));
  writeFileSync(join(root, "eval/labels/labels.json"), JSON.stringify({ items: [] }));
  const entry = (name: string) => ({ path: `eval/sets/${name}.json`, sha256: sha256File(join(root, `eval/sets/${name}.json`)), items: 1 });
  const manifest: Manifest = {
    manifestVersion: 1, frozenAt: "2026-11-27T00:00:00.000Z", note: "test",
    sets: { b1: entry("b1"), b2: entry("b2"), b3a: entry("b3a"), b3b: entry("b3b") },
    labels: { path: "eval/labels/labels.json", sha256: sha256File(join(root, "eval/labels/labels.json")) },
  };
  writeFileSync(join(root, MANIFEST_PATH), JSON.stringify(manifest));
  return root;
}

describe("frozen benchmark sets", () => {
  it("F01 loads a set whose file and labels match the manifest", () => {
    const root = frozenRepo();
    expect(loadFrozenSet(root, "b2").content).toEqual({ set: "b2", items: [{ id: "b2-01", text: "x" }] });
  });

  it("F02 refuses a set whose bytes changed after the freeze, even by one character", () => {
    const root = frozenRepo();
    writeFileSync(join(root, "eval/sets/b3a.json"), JSON.stringify({ set: "b3a", items: [{ id: "b3a-01", text: "y" }] }));
    expect(() => loadFrozenSet(root, "b3a")).toThrow(FrozenSetRefused);
    expect(() => loadFrozenSet(root, "b3a")).toThrow(/b3a\.json has SHA-256 [0-9a-f]{64}, the manifest says/);
  });

  it("F03 refuses every set when the labels changed after the freeze", () => {
    const root = frozenRepo();
    writeFileSync(join(root, "eval/labels/labels.json"), JSON.stringify({ items: [{ id: "b1-01" }] }));
    expect(() => loadFrozenSet(root, "b1")).toThrow(/labels eval\/labels\/labels\.json has SHA-256/);
  });

  it("F04 refuses a set name that is not frozen, such as the dev set", () => {
    expect(() => loadFrozenSet(frozenRepo(), "dev")).toThrow(/dev is not a frozen benchmark set/);
  });

  it("F05 refuses to run when there is no manifest", () => {
    const root = mkdtempSync(join(tmpdir(), "alkawari-unfrozen-"));
    expect(() => loadFrozenSet(root, "b1")).toThrow(/manifest\.json does not exist/);
  });

  it("F06 refuses when a frozen set file is missing", () => {
    const root = frozenRepo();
    rmSync(join(root, "eval/sets/b1.json"));
    expect(() => loadFrozenSet(root, "b1")).toThrow(/set b1 file eval\/sets\/b1\.json is missing/);
  });
});

function withV2(root: string, freezeSets: readonly string[]): string {
  mkdirSync(join(root, "eval/labels"), { recursive: true });
  const sets: Record<string, unknown> = {};
  for (const name of freezeSets) {
    writeFileSync(join(root, `eval/sets/${name}.json`), JSON.stringify({ set: name, items: [{ id: `${name}-01`, text: "z" }] }));
    writeFileSync(join(root, `eval/labels/${name}.json`), JSON.stringify({ items: [] }));
    sets[name] = {
      path: `eval/sets/${name}.json`, sha256: sha256File(join(root, `eval/sets/${name}.json`)), items: 1,
      labels: { path: `eval/labels/${name}.json`, sha256: sha256File(join(root, `eval/labels/${name}.json`)) },
    };
  }
  const manifest: unknown = JSON.parse(readFileSync(join(root, MANIFEST_PATH), "utf8"));
  writeFileSync(join(root, MANIFEST_PATH), JSON.stringify({ ...(manifest as object), v2: { note: "test", freezes: [{ freezeId: "v2a", frozenAt: "2026-11-28T00:00:00.000Z", note: "test", sets }] } }));
  return root;
}

describe("frozen benchmark v2 sets", () => {
  it("F08 loads a v2 set and its own labels file when both match the v2 freeze", () => {
    const loaded = loadFrozenSet(withV2(frozenRepo(), ["b5"]), "b5");
    expect(loaded).toMatchObject({ name: "b5", benchmarkVersion: 2, freezeId: "v2a" });
    expect(loaded.labelsPath.endsWith("eval/labels/b5.json")).toBe(true);
  });

  it("F09 refuses a v2 set that is not frozen yet, so no planner call can touch it before its freeze", () => {
    expect(() => loadFrozenSet(withV2(frozenRepo(), ["b5"]), "b4")).toThrow(/b4 is a v2 set that is not frozen yet/);
    expect(() => loadFrozenSet(frozenRepo(), "b2-sample")).toThrow(/not frozen yet/);
  });

  it("F10 refuses a v2 set whose labels changed after its freeze, and leaves v1 sets loading", () => {
    const root = withV2(frozenRepo(), ["b5", "b2-sample"]);
    writeFileSync(join(root, "eval/labels/b5.json"), JSON.stringify({ items: [{ id: "b5-01" }] }));
    expect(() => loadFrozenSet(root, "b5")).toThrow(/labels of b5 eval\/labels\/b5\.json has SHA-256/);
    expect(loadFrozenSet(root, "b2-sample").name).toBe("b2-sample");
    expect(loadFrozenSet(root, "b1").benchmarkVersion).toBe(1);
  });
});

describe("the committed benchmark freeze", () => {
  it("F07 every committed set and the labels match evidence/benchmark/manifest.json", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    for (const name of SETS) expect(loadFrozenSet(root, name).name).toBe(name);
  });

  it("F11 the committed v2a sets B5 and B2-sample and their labels match the manifest's v2 section", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    expect(["b5", "b2-sample"].map((name) => loadFrozenSet(root, name).freezeId)).toEqual(["v2a", "v2a"]);
  });
});
