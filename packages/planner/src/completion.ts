import { z } from "zod";
import { ENVELOPE_KEY } from "./responseSchema.ts";

const usageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative(),
  completion_tokens: z.number().int().nonnegative(),
  total_tokens: z.number().int().nonnegative(),
});

const completionSchema = z.object({
  id: z.string().optional(),
  model: z.string(),
  choices: z.array(z.object({
    finish_reason: z.string().nullable(),
    message: z.object({ content: z.string().nullable() }),
  })).min(1),
  usage: usageSchema.optional(),
});

const providerErrorSchema = z.object({
  error: z.object({ message: z.string().optional(), code: z.string().nullable().optional(), type: z.string().optional() }),
});

export interface TokenUsage {
  readonly promptTokens: number;
  readonly completionTokens: number;
  readonly totalTokens: number;
}

export interface Completion {
  readonly providerRequestId: string | null;
  readonly providerModel: string;
  readonly finishReason: string | null;
  readonly content: string | null;
  readonly usage: TokenUsage | null;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text) as unknown;
  } catch (error: unknown) {
    if (error instanceof SyntaxError) return undefined;
    throw error;
  }
}

export function readCompletion(bodyText: string): Completion | null {
  const parsed = completionSchema.safeParse(parseJson(bodyText));
  if (!parsed.success) return null;
  const choice = parsed.data.choices[0];
  if (choice === undefined) return null;
  const usage = parsed.data.usage;
  return {
    providerRequestId: parsed.data.id ?? null,
    providerModel: parsed.data.model,
    finishReason: choice.finish_reason,
    content: choice.message.content,
    usage: usage === undefined
      ? null
      : { promptTokens: usage.prompt_tokens, completionTokens: usage.completion_tokens, totalTokens: usage.total_tokens },
  };
}

export interface ProviderError {
  readonly code: string | null;
  readonly message: string | null;
}

export function readProviderError(bodyText: string | null): ProviderError | null {
  if (bodyText === null) return null;
  const parsed = providerErrorSchema.safeParse(parseJson(bodyText));
  if (!parsed.success) return null;
  return { code: parsed.data.error.code ?? null, message: parsed.data.error.message ?? null };
}

export interface ModelOutput {
  readonly output: unknown;
  readonly outputIsJson: boolean;
  readonly envelopeRemoved: boolean;
}

function isEnvelope(value: unknown): value is Readonly<Record<typeof ENVELOPE_KEY, unknown>> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const keys = Object.keys(value);
  return keys.length === 1 && keys[0] === ENVELOPE_KEY;
}

export function modelOutput(content: string | null): ModelOutput {
  if (content === null) return { output: null, outputIsJson: false, envelopeRemoved: false };
  const value = parseJson(content);
  if (value === undefined) return { output: content, outputIsJson: false, envelopeRemoved: false };
  if (!isEnvelope(value)) return { output: value, outputIsJson: true, envelopeRemoved: false };
  return { output: value[ENVELOPE_KEY], outputIsJson: true, envelopeRemoved: true };
}
