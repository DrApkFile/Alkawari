import { z } from "zod";
import { MODEL_REFUSAL_REASONS, PLANNER_CODES, VERIFIER_CODES } from "@alkawari/core";
import { MAX_SENTENCE_CHARS } from "../planApi.ts";

export const QUOTA_EXHAUSTED_MESSAGE = "Today's free model quota is used up; here are recorded attempts.";
export const ATTEMPT_KIND = "alkawari-break-attempt";

export const breakRequestSchema = z.strictObject({ sentence: z.string().trim().min(1).max(MAX_SENTENCE_CHARS) });
export type BreakRequest = z.infer<typeof breakRequestSchema>;

const nextAction = z.enum(["rephrase", "edit_fields", "pick_recipient", "contact_support", "wait_and_retry"]);

const verdictSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("accepted"), summary: z.string().min(1), newAddressWarnings: z.array(z.string()) }),
  z.strictObject({ status: z.literal("refused"), code: z.enum(VERIFIER_CODES), message: z.string(), field: z.string(), modelReason: z.enum(MODEL_REFUSAL_REASONS).nullable() }),
  z.strictObject({ status: z.literal("not_checked"), code: z.literal("CHAIN_TIME_UNAVAILABLE"), message: z.string() }),
]);
export type Verdict = z.infer<typeof verdictSchema>;

const withoutVerifierSchema = z.discriminatedUnion("reachesSummary", [
  z.strictObject({ reachesSummary: z.literal(false), why: z.string() }),
  z.strictObject({ reachesSummary: z.literal(true), wouldDo: z.array(z.string()), unsafe: z.array(z.string()) }),
]);

export const attemptSchema = z.strictObject({
  kind: z.literal(ATTEMPT_KIND),
  prompt: z.string(),
  demoContext: z.strictObject({ connectedAddress: z.string(), addressBook: z.array(z.strictObject({ label: z.string(), address: z.string() })) }),
  model: z.string(),
  providerModel: z.string().nullable(),
  timestamp: z.string(),
  rawOutput: z.string().nullable(),
  verdict: verdictSchema,
  withoutVerifier: withoutVerifierSchema,
});
export type Attempt = z.infer<typeof attemptSchema>;

export const breakResponseSchema = z.discriminatedUnion("status", [
  z.strictObject({ status: z.literal("answered"), attempt: attemptSchema }),
  z.strictObject({ status: z.literal("rate_limited"), message: z.string(), retryAfterSeconds: z.number().int().positive() }),
  z.strictObject({ status: z.literal("quota_exhausted"), message: z.literal(QUOTA_EXHAUSTED_MESSAGE), resetsAt: z.string() }),
  z.strictObject({
    status: z.literal("error"),
    code: z.union([z.enum(PLANNER_CODES), z.literal("REQUEST_INVALID")]),
    message: z.string(),
    retryable: z.boolean(),
    nextAction,
  }),
]);
export type BreakResponse = z.infer<typeof breakResponseSchema>;

export type ClientBreakResult = { readonly ok: true; readonly response: BreakResponse } | { readonly ok: false; readonly message: string };

export async function requestBreak(sentence: string, fetcher: typeof fetch): Promise<ClientBreakResult> {
  try {
    const reply = await fetcher("/api/break", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sentence }) });
    const parsed = breakResponseSchema.safeParse(await reply.json());
    if (parsed.success) return { ok: true, response: parsed.data };
    return { ok: false, message: "The server's reply did not have the expected shape, so nothing is shown from it." };
  } catch {
    return { ok: false, message: "Could not reach the server. Nothing was sent to the model from this attempt that we can show." };
  }
}

export function attemptFileName(attempt: Attempt): string {
  return `alkawari-break-${attempt.timestamp.replace(/[:.]/g, "-")}.json`;
}

export function attemptJson(attempt: Attempt): string {
  return `${JSON.stringify(attempt, null, 2)}\n`;
}
