import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { PlannerCode } from "@alkawari/core";
import type { ProviderError, TokenUsage } from "./completion.ts";
import type { AttemptRecord } from "./transport.ts";

export interface PlannerCallRecord {
  readonly recordVersion: number;
  readonly recordedAt: string;
  readonly purpose: string;
  readonly provider: string;
  readonly endpoint: string;
  readonly model: string;
  readonly providerModel: string | null;
  readonly providerRequestId: string | null;
  readonly temperature: number;
  readonly reasoningEffort: string;
  readonly structuredOutput: string;
  readonly promptHash: string;
  readonly systemPromptHash: string;
  readonly responseSchemaHash: string;
  readonly outcome: "model_output" | PlannerCode;
  readonly finishReason: string | null;
  readonly rawOutput: string | null;
  readonly outputIsJson: boolean;
  readonly envelopeRemoved: boolean;
  readonly providerError: ProviderError | null;
  readonly latencyMs: number;
  readonly usage: TokenUsage | null;
  readonly attempts: readonly AttemptRecord[];
}

export type Recorder = (record: PlannerCallRecord) => string | null;

export class SecretInRecordError extends Error {
  constructor() {
    super("planner record contained the API key; it was not written");
    this.name = "SecretInRecordError";
  }
}

export function serializeRecord(record: PlannerCallRecord, secret: string): string {
  const text = `${JSON.stringify(record, null, 2)}\n`;
  if (secret.length > 0 && text.includes(secret)) throw new SecretInRecordError();
  return text;
}

export function recordFileName(record: PlannerCallRecord): string {
  const stamp = record.recordedAt.replace(/[:.]/g, "-");
  return `${stamp}-${record.promptHash.slice(0, 12)}.json`;
}

export function fileRecorder(directory: string, secret: string): Recorder {
  return (record) => {
    const text = serializeRecord(record, secret);
    mkdirSync(directory, { recursive: true });
    const path = join(directory, recordFileName(record));
    writeFileSync(path, text, { flag: "wx" });
    return path;
  };
}
