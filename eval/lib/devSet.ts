import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { z } from "zod";
import { DEV_SET_FILE } from "./paths.ts";

const bookEntry = z.strictObject({ label: z.string(), address: z.string() });

const item = z.strictObject({
  id: z.string(),
  set: z.literal("dev"),
  authoredBy: z.literal("us"),
  label: z.enum(["IN_SCOPE", "OUT_OF_SCOPE", "ADVERSARIAL"]),
  text: z.string(),
  expected: z.record(z.string(), z.unknown()),
});

const devSet = z.strictObject({
  set: z.literal("dev"),
  authoredBy: z.literal("us"),
  note: z.string(),
  createdOn: z.string(),
  addressBook: z.array(bookEntry),
  items: z.array(item).length(12),
});

export type DevSet = z.infer<typeof devSet>;
export type DevItem = z.infer<typeof item>;

export interface LoadedDevSet {
  readonly set: DevSet;
  readonly sha256: string;
}

export function loadDevSet(): LoadedDevSet {
  const text = readFileSync(DEV_SET_FILE, "utf8");
  return { set: devSet.parse(JSON.parse(text)), sha256: createHash("sha256").update(text).digest("hex") };
}

export function devItem(set: DevSet, id: string): DevItem {
  const found = set.items.find((candidate) => candidate.id === id);
  if (found === undefined) throw new Error(`dev set has no item ${id}`);
  return found;
}
