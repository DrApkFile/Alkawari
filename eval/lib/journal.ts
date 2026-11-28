import { appendFileSync, existsSync, readFileSync } from "node:fs";
import { z } from "zod";

export const journalHeader = z.strictObject({
  type: z.literal("header"),
  runId: z.string(),
  set: z.string(),
  benchmarkVersion: z.union([z.literal(1), z.literal(2)]),
  freezeId: z.string(),
  setSha256: z.string(),
  labelsSha256: z.string(),
  gitCommit: z.string(),
  gitDirty: z.boolean(),
  startedAt: z.string(),
  model: z.string(),
  provider: z.string(),
  temperature: z.number(),
});
export type JournalHeader = z.infer<typeof journalHeader>;

const line = z.discriminatedUnion("type", [
  journalHeader,
  z.strictObject({ type: z.literal("session"), at: z.string(), gitCommit: z.string(), gitDirty: z.boolean() }),
  z.strictObject({ type: z.literal("quota_stop"), at: z.string(), tokensToday: z.number(), resumeAfter: z.string(), nextItem: z.string() }),
  z.strictObject({ type: z.literal("item"), result: z.record(z.string(), z.unknown()) }),
]);
export type JournalLine = z.infer<typeof line>;
const resultId = z.object({ id: z.string() }).loose();

export interface Journal {
  readonly header: JournalHeader;
  readonly lines: readonly JournalLine[];
  readonly results: readonly Readonly<Record<string, unknown>>[];
  readonly doneIds: ReadonlySet<string>;
  readonly append: (entry: JournalLine) => void;
}

function serialize(entry: JournalLine): string {
  return `${JSON.stringify(entry, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value))}\n`;
}

export function openJournal(path: string, fresh: JournalHeader): Journal {
  const isNew = !existsSync(path);
  if (isNew) appendFileSync(path, serialize(fresh), { flag: "wx" });
  const lines = readFileSync(path, "utf8").split("\n").filter((text) => text !== "").map((text) => line.parse(JSON.parse(text)));
  const header = journalHeader.parse(lines[0]);
  for (const key of ["runId", "set", "setSha256", "labelsSha256", "freezeId"] as const) {
    if (header[key] !== fresh[key]) throw new Error(`run ${header.runId} journal has ${key} ${header[key]}, this start has ${fresh[key]}; use a new run id`);
  }
  const results = lines.flatMap((entry) => (entry.type === "item" ? [entry.result] : []));
  const doneIds = new Set(results.map((result) => resultId.parse(result).id));
  return { header, lines, results, doneIds, append: (entry) => { appendFileSync(path, serialize(entry)); } };
}
