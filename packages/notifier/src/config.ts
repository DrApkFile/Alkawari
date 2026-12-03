import { getAddress, isAddress, type Address } from "viem";
import { z } from "zod";

export const DEFAULT_STATE_DIR = ".notifier";
const TOKEN = /^\d{6,12}:[A-Za-z0-9_-]{30,}$/;

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().regex(TOKEN, "TELEGRAM_BOT_TOKEN does not look like a bot token from @BotFather"),
  WATCH_OWNER: z.string().refine((value) => isAddress(value, { strict: false }), "WATCH_OWNER must be a 0x wallet address"),
  BASE_SEPOLIA_RPC: z.url().optional(),
  UNICHAIN_SEPOLIA_RPC: z.url().optional(),
  NOTIFIER_STATE_DIR: z.string().min(1).optional(),
}).loose();

export interface NotifierConfig {
  readonly botToken: string;
  readonly owner: Address;
  readonly rpcUrls: Readonly<Record<number, string | undefined>>;
  readonly stateDir: string;
}

export type ConfigResult = { readonly ok: true; readonly config: NotifierConfig } | { readonly ok: false; readonly problems: readonly string[] };

export function readConfig(env: Readonly<Record<string, string | undefined>>, baseChainId: number, unichainChainId: number): ConfigResult {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return { ok: false, problems: parsed.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`) };
  const data = parsed.data;
  return {
    ok: true,
    config: {
      botToken: data.TELEGRAM_BOT_TOKEN,
      owner: getAddress(data.WATCH_OWNER),
      rpcUrls: { [baseChainId]: data.BASE_SEPOLIA_RPC, [unichainChainId]: data.UNICHAIN_SEPOLIA_RPC },
      stateDir: data.NOTIFIER_STATE_DIR ?? DEFAULT_STATE_DIR,
    },
  };
}

export function redact(text: string, secret: string): string {
  return secret.length === 0 ? text : text.split(secret).join("<bot token>");
}
