import { describePlannerCode, type AlkawariError, type PlannerCode } from "@alkawari/core";
import { modelOutput, readCompletion, readProviderError, type Completion } from "./completion.ts";
import type { PlannerConfig } from "./config.ts";
import {
  GROQ_CHAT_COMPLETIONS_URL,
  PLANNER_MODEL,
  PLANNER_PROVIDER,
  PLANNER_REASONING_EFFORT,
  PLANNER_TEMPERATURE,
  RECORD_VERSION,
  REQUEST_TIMEOUT_MS,
  STRUCTURED_OUTPUT_MODE,
} from "./constants.ts";
import type { PlannerInput } from "./prompt.ts";
import type { PlannerCallRecord, Recorder } from "./record.ts";
import { buildRequest, RESPONSE_SCHEMA_HASH, sha256, type PlannerProfile } from "./request.ts";
import { postWithRetry, type FetchLike, type TransportOutcome } from "./transport.ts";

const SERVER_ERROR_FLOOR = 500;

export interface PlannerDeps {
  readonly fetch: FetchLike;
  readonly sleep: (ms: number) => Promise<void>;
  readonly elapsedMs: () => number;
  readonly wallClock: () => Date;
  readonly recorder: Recorder;
  readonly timeoutMs?: number;
}

export interface PlannerCall {
  readonly input: PlannerInput;
  readonly config: PlannerConfig;
  readonly purpose: string;
  readonly profile?: PlannerProfile;
}

export type PlannerResult =
  | { readonly ok: true; readonly output: unknown; readonly record: PlannerCallRecord; readonly recordPath: string | null }
  | {
      readonly ok: false;
      readonly error: AlkawariError;
      readonly retryAfterSeconds: number | null;
      readonly record: PlannerCallRecord;
      readonly recordPath: string | null;
    };

function failureCode(outcome: TransportOutcome, completion: Completion | null): PlannerCode | null {
  switch (outcome.final) {
    case "ok":
      return completion === null ? "PLANNER_UNAVAILABLE" : null;
    case "rate_limited":
      return "PLANNER_BUSY";
    case "timeout":
      return "PLANNER_TIMEOUT";
    case "network_error":
      return "PLANNER_UNAVAILABLE";
    case "http_error":
      return outcome.httpStatus !== null && outcome.httpStatus >= SERVER_ERROR_FLOOR ? "PLANNER_UNAVAILABLE" : "PLANNER_REQUEST_REJECTED";
  }
}

export async function runPlanner(call: PlannerCall, deps: PlannerDeps): Promise<PlannerResult> {
  const request = buildRequest(call.input, call.profile);
  const recordedAt = deps.wallClock().toISOString();
  const started = deps.elapsedMs();
  const outcome = await postWithRetry(
    GROQ_CHAT_COMPLETIONS_URL,
    {
      method: "POST",
      headers: { authorization: `Bearer ${call.config.apiKey}`, "content-type": "application/json" },
      body: request.body,
    },
    { fetch: deps.fetch, sleep: deps.sleep, elapsedMs: deps.elapsedMs, timeoutMs: deps.timeoutMs ?? REQUEST_TIMEOUT_MS },
  );
  const latencyMs = Math.round(deps.elapsedMs() - started);
  const completion = outcome.final === "ok" && outcome.bodyText !== null ? readCompletion(outcome.bodyText) : null;
  const code = failureCode(outcome, completion);
  const output = modelOutput(completion?.content ?? null);
  const record: PlannerCallRecord = {
    recordVersion: RECORD_VERSION,
    recordedAt,
    purpose: call.purpose,
    provider: PLANNER_PROVIDER,
    endpoint: GROQ_CHAT_COMPLETIONS_URL,
    model: PLANNER_MODEL,
    providerModel: completion?.providerModel ?? null,
    providerRequestId: completion?.providerRequestId ?? null,
    temperature: PLANNER_TEMPERATURE,
    reasoningEffort: PLANNER_REASONING_EFFORT,
    structuredOutput: STRUCTURED_OUTPUT_MODE,
    promptHash: request.promptHash,
    systemPromptHash: request.systemPromptHash,
    responseSchemaHash: call.profile === undefined ? RESPONSE_SCHEMA_HASH : sha256(JSON.stringify(call.profile.responseSchema)),
    outcome: code ?? "model_output",
    finishReason: completion?.finishReason ?? null,
    rawOutput: completion?.content ?? null,
    outputIsJson: output.outputIsJson,
    envelopeRemoved: output.envelopeRemoved,
    providerError: outcome.final === "ok" ? null : readProviderError(outcome.bodyText),
    latencyMs,
    usage: completion?.usage ?? null,
    attempts: outcome.attempts,
  };
  const recordPath = deps.recorder(record);
  if (code === null) return { ok: true, output: output.output, record, recordPath };
  return { ok: false, error: describePlannerCode(code), retryAfterSeconds: outcome.retryAfterSeconds, record, recordPath };
}
