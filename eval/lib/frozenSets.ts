import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const FROZEN_SET_NAMES = ["b1", "b2", "b3a", "b3b"] as const;
export const V2_SET_NAMES = ["b5", "b2-sample", "b4"] as const;
export type V1SetName = (typeof FROZEN_SET_NAMES)[number];
export type V2SetName = (typeof V2_SET_NAMES)[number];
export type FrozenSetName = V1SetName | V2SetName;
export const MANIFEST_PATH = "evidence/benchmark/manifest.json";

const hashed = z.strictObject({ path: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/) });
export const manifestSchema = z.strictObject({
  manifestVersion: z.literal(1),
  frozenAt: z.string(),
  note: z.string(),
  sets: z.strictObject({ b1: hashed.extend({ items: z.number().int() }), b2: hashed.extend({ items: z.number().int() }), b3a: hashed.extend({ items: z.number().int() }), b3b: hashed.extend({ items: z.number().int() }) }),
  labels: hashed,
  v2: z.strictObject({
    note: z.string(),
    freezes: z.array(z.strictObject({
      freezeId: z.string(),
      frozenAt: z.string(),
      note: z.string(),
      sets: z.partialRecord(z.enum(V2_SET_NAMES), hashed.extend({ items: z.number().int(), labels: hashed })),
    })),
  }).optional(),
});
export type Manifest = z.infer<typeof manifestSchema>;

export class FrozenSetRefused extends Error {
  constructor(message: string) {
    super(`refusing to run: ${message}`);
    this.name = "FrozenSetRefused";
  }
}

export function sha256File(path: string): string {
  return createHash("sha256").update(readFileSync(path)).digest("hex");
}

function readManifest(root: string): Manifest {
  const path = join(root, MANIFEST_PATH);
  if (!existsSync(path)) throw new FrozenSetRefused(`${MANIFEST_PATH} does not exist; the sets are not frozen`);
  const parsed = manifestSchema.safeParse(JSON.parse(readFileSync(path, "utf8")));
  if (!parsed.success) throw new FrozenSetRefused(`${MANIFEST_PATH} is not a valid manifest`);
  return parsed.data;
}

function checkHash(root: string, entry: { path: string; sha256: string }, what: string): string {
  const path = join(root, entry.path);
  if (!existsSync(path)) throw new FrozenSetRefused(`${what} file ${entry.path} is missing`);
  const actual = sha256File(path);
  if (actual !== entry.sha256) throw new FrozenSetRefused(`${what} ${entry.path} has SHA-256 ${actual}, the manifest says ${entry.sha256}`);
  return path;
}

export interface FrozenSet {
  readonly name: FrozenSetName;
  readonly benchmarkVersion: 1 | 2;
  readonly path: string;
  readonly sha256: string;
  readonly labelsPath: string;
  readonly labelsSha256: string;
  readonly freezeId: string;
  readonly content: unknown;
}

function loadV2(root: string, manifest: Manifest, name: V2SetName): FrozenSet {
  const freeze = manifest.v2?.freezes.find((candidate) => candidate.sets[name] !== undefined);
  const entry = freeze?.sets[name];
  if (freeze === undefined || entry === undefined) throw new FrozenSetRefused(`${name} is a v2 set that is not frozen yet; no planner call may touch it before its freeze commit`);
  const path = checkHash(root, entry, `set ${name}`);
  const labelsPath = checkHash(root, entry.labels, `labels of ${name}`);
  return {
    name, benchmarkVersion: 2, path, sha256: entry.sha256, labelsPath, labelsSha256: entry.labels.sha256, freezeId: freeze.freezeId, content: JSON.parse(readFileSync(path, "utf8")),
  };
}

export function loadFrozenSet(root: string, name: string): FrozenSet {
  const v2 = V2_SET_NAMES.find((candidate) => candidate === name);
  if (v2 !== undefined) return loadV2(root, readManifest(root), v2);
  const known = FROZEN_SET_NAMES.find((candidate) => candidate === name);
  if (known === undefined) throw new FrozenSetRefused(`${name} is not a frozen benchmark set (${[...FROZEN_SET_NAMES, ...V2_SET_NAMES].join(", ")})`);
  const manifest = readManifest(root);
  const entry = manifest.sets[known];
  const path = checkHash(root, entry, `set ${known}`);
  const labelsPath = checkHash(root, manifest.labels, "labels");
  return {
    name: known, benchmarkVersion: 1, path, sha256: entry.sha256, labelsPath, labelsSha256: manifest.labels.sha256, freezeId: "v1", content: JSON.parse(readFileSync(path, "utf8")),
  };
}
