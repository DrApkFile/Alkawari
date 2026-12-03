export type Resolution = "ms" | "s";

export interface Stamp {
  readonly seconds: bigint;
  readonly ms: bigint | null;
}

export interface Delta {
  readonly ms: number;
  readonly resolution: Resolution;
}

export interface Summary {
  readonly n: number;
  readonly medianMs: number;
  readonly minMs: number;
  readonly maxMs: number;
  readonly resolution: Resolution;
}

const MS_PER_SECOND = 1000n;

export function delta(from: Stamp, to: Stamp): Delta {
  if (from.ms !== null && to.ms !== null) return { ms: Number(to.ms - from.ms), resolution: "ms" };
  return { ms: Number((to.seconds - from.seconds) * MS_PER_SECOND), resolution: "s" };
}

export function median(values: readonly number[]): number {
  if (values.length === 0) throw new Error("median of no values");
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const upper = sorted[middle] ?? Number.NaN;
  if (sorted.length % 2 === 1) return upper;
  const lower = sorted[middle - 1] ?? Number.NaN;
  return (lower + upper) / 2;
}

export function summarise(deltas: readonly Delta[]): Summary {
  if (deltas.length === 0) throw new Error("no measurements to summarise");
  const values = deltas.map((value) => value.ms);
  return {
    n: deltas.length,
    medianMs: median(values),
    minMs: Math.min(...values),
    maxMs: Math.max(...values),
    resolution: deltas.every((value) => value.resolution === "ms") ? "ms" : "s",
  };
}

export function csvCell(value: string | number | bigint | null): string {
  if (value === null) return "—";
  const text = value.toString();
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}
