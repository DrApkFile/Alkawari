import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";

export const FROZEN_SET_NAMES = ["b1", "b2", "b3a", "b3b"] as const;
export type FrozenSetName = (typeof FROZEN_SET_NAMES)[number];
export const MANIFEST_PATH = "evidence/benchmark/manifest.json";

const hashed = z.strictObject({ path: z.string(), sha256: z.string().regex(/^[0-9a-f]{64}$/) });
export const manifestSchema = z.strictObject({
  manifestVersion: z.literal(1),
  frozenAt: z.string(),
  note: z.string(),
  sets: z.strictObject({ b1: hashed.extend({ items: z.number().int() }), b2: hashed.extend({ items: z.number().int() }), b3a: hashed.extend({ items: z.number().int() }), b3b: hashed.extend({ items: z.number().int() }) }),
  labels: hashed,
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
  readonly path: string;
  readonly sha256: string;
  readonly labelsSha256: string;
  readonly content: unknown;
}

export function loadFrozenSet(root: string, name: string): FrozenSet {
  const known = FROZEN_SET_NAMES.find((candidate) => candidate === name);
  if (known === undefined) throw new FrozenSetRefused(`${name} is not a frozen benchmark set (${FROZEN_SET_NAMES.join(", ")})`);
  const manifest = readManifest(root);
  const entry = manifest.sets[known];
  const path = checkHash(root, entry, `set ${known}`);
  checkHash(root, manifest.labels, "labels");
  return { name: known, path, sha256: entry.sha256, labelsSha256: manifest.labels.sha256, content: JSON.parse(readFileSync(path, "utf8")) };
}
