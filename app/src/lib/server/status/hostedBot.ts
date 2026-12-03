import { z } from "zod";
import type { Check } from "./types.ts";

export const HOSTED_RUN_MAX_AGE_MS = 3 * 60 * 1_000;
export const HOSTED_LAG_MAX_SECONDS = 300;

const healthSchema = z.object({
  kind: z.literal("alkawari-hosted-bot-health"),
  deployment: z.number(),
  deploymentFound: z.boolean(),
  lastRunAt: z.string().nullable(),
  lastRunOk: z.boolean().nullable(),
  lastProblem: z.string().nullable(),
  chains: z.array(z.object({ chainId: z.number(), lagBlocks: z.number(), lagSeconds: z.number().nullable() }).loose()),
  counts: z.object({ linkedWallets: z.number(), sentLast24h: z.number() }).loose(),
}).loose();

export type HostedHealthRead = { readonly kind: "not_configured" } | { readonly kind: "unreachable"; readonly error: string } | { readonly kind: "read"; readonly body: unknown };

const TITLE = "Hosted Telegram bot";

function amber(value: string, reason: string, raw: string | null = null): Check {
  return { id: "hosted-bot", title: TITLE, level: "amber", value, reason, raw };
}

export function hostedBotCheck(read: HostedHealthRead, nowMs: number): Check {
  if (read.kind === "not_configured") return amber("not configured", "This app has no HOSTED_BOT_URL, so the Get alerts on Telegram button is off.");
  if (read.kind === "unreachable") return amber("not checked", `Could not read the bot service's /health: ${read.error}.`);
  const parsed = healthSchema.safeParse(read.body);
  if (!parsed.success) return amber("not checked", "The bot service's /health answer was not in the expected shape.");
  const health = parsed.data;
  const raw = `deployment ${health.deployment}; ${health.counts.linkedWallets} linked; ${health.counts.sentLast24h} sent in 24 h`;
  if (!health.deploymentFound) return amber("waiting for its deployment", `The bot service watches deployment ${health.deployment}, which is not in addresses.json yet.`, raw);
  if (health.lastRunAt === null) return amber("no cron run yet", "The bot service has not finished a cron run.", raw);
  const ageMs = nowMs - Date.parse(health.lastRunAt);
  if (ageMs > HOSTED_RUN_MAX_AGE_MS) return amber(`last run ${Math.round(ageMs / 60_000)} min ago`, "The cron runs every minute; a run older than three minutes means it is delayed or failing.", raw);
  if (health.lastRunOk !== true) return amber("last run had a problem", health.lastProblem ?? "The last run did not finish cleanly.", raw);
  const lagging = health.chains.find((chain) => chain.lagSeconds === null || chain.lagSeconds > HOSTED_LAG_MAX_SECONDS);
  if (lagging !== undefined) return amber(`behind on chain ${lagging.chainId}`, `The cursor is ${lagging.lagBlocks} blocks behind; alerts for that chain are late.`, raw);
  return { id: "hosted-bot", title: TITLE, level: "green", value: `ran ${Math.round(ageMs / 1_000)} s ago`, reason: "The hosted bot's last cron run finished cleanly and every chain is within five minutes of the chain head.", raw };
}
