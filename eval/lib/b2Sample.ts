import { createHash } from "node:crypto";

export const B2_SAMPLE_SIZE = 60;

export function idHash(id: string): string {
  return createHash("sha256").update(id, "utf8").digest("hex");
}

export function b2SampleIds(ids: readonly string[], size: number = B2_SAMPLE_SIZE): string[] {
  if (new Set(ids).size !== ids.length) throw new Error("B2 item IDs are not unique");
  if (ids.length < size) throw new Error(`B2 has ${ids.length} items, fewer than the sample size ${size}`);
  return [...ids].sort((a, b) => (idHash(a) < idHash(b) ? -1 : idHash(a) > idHash(b) ? 1 : 0)).slice(0, size);
}
