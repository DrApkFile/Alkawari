import { z } from "zod";

const envSchema = z.object({ GROQ_API_KEY: z.string().trim().min(1) });

export interface PlannerConfig {
  readonly apiKey: string;
}

export type ConfigResult = { readonly ok: true; readonly config: PlannerConfig } | { readonly ok: false; readonly missing: "GROQ_API_KEY" };

export function readPlannerConfig(env: Readonly<Record<string, string | undefined>>): ConfigResult {
  const parsed = envSchema.safeParse({ GROQ_API_KEY: env["GROQ_API_KEY"] });
  if (!parsed.success) return { ok: false, missing: "GROQ_API_KEY" };
  return { ok: true, config: { apiKey: parsed.data.GROQ_API_KEY } };
}
