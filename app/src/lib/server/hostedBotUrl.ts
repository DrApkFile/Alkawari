import { z } from "zod";

const urlSchema = z.url({ protocol: /^https?$/ });

export function hostedBotUrl(env: Readonly<Record<string, string | undefined>> = process.env): string | null {
  const parsed = urlSchema.safeParse(env["HOSTED_BOT_URL"]);
  return parsed.success ? parsed.data.replace(/\/$/, "") : null;
}
