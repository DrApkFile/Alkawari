import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "zod";
import type { CallRecordView } from "./pacer.ts";

const record = z.object({
  recordedAt: z.string(),
  purpose: z.string(),
  outcome: z.string(),
  rawOutput: z.string().nullable(),
  usage: z.object({ totalTokens: z.number() }).loose().nullable(),
}).loose();

export function readCallRecords(directory: string, relativeTo: string): CallRecordView[] {
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter((name) => name.endsWith(".json")).sort().map((name) => {
    const path = join(directory, name);
    const parsed = record.parse(JSON.parse(readFileSync(path, "utf8")));
    return {
      file: path.startsWith(relativeTo) ? path.slice(relativeTo.length) : path,
      recordedAt: parsed.recordedAt, purpose: parsed.purpose, outcome: parsed.outcome, rawOutput: parsed.rawOutput, totalTokens: parsed.usage?.totalTokens ?? null,
    };
  });
}

export function runPurpose(runId: string, itemId: string): string {
  return `benchmark run-${runId} ${itemId}`;
}
