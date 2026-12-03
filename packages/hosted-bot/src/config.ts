import { z } from "zod";
import { TESTNET_REGISTRY, type DeploymentEntry } from "@alkawari/core";
import type { D1DatabaseLike } from "./sql.ts";

const SECRET = /^[A-Za-z0-9_-]{32,256}$/;

const envSchema = z.object({
  TELEGRAM_BOT_TOKEN: z.string().regex(/^\d{6,12}:[A-Za-z0-9_-]{30,}$/),
  TELEGRAM_WEBHOOK_SECRET: z.string().regex(SECRET),
  IP_HASH_SALT: z.string().min(32),
  BOT_USERNAME: z.string().regex(/^[A-Za-z0-9_]{5,32}$/),
  APP_ORIGIN: z.url(),
  ALKAWARI_DEPLOYMENT: z.string().regex(/^\d+$/),
  BASE_SEPOLIA_RPC: z.url().optional(),
  UNICHAIN_SEPOLIA_RPC: z.url().optional(),
}).loose();

export interface Env {
  readonly DB: D1DatabaseLike;
  readonly [name: string]: unknown;
}

export interface BotConfig {
  readonly botToken: string;
  readonly webhookSecret: string;
  readonly ipSalt: string;
  readonly botUsername: string;
  readonly appOrigin: string;
  readonly deploymentId: number;
  readonly deployment: DeploymentEntry | null;
  readonly rpcUrls: Readonly<Record<number, string>>;
}

const BASE_PUBLIC_RPC = "https://sepolia.base.org";
const UNICHAIN_PUBLIC_RPC = "https://sepolia.unichain.org";

export function readBotConfig(env: Env): BotConfig | null {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) return null;
  const data = parsed.data;
  const deploymentId = Number(data.ALKAWARI_DEPLOYMENT);
  const deployment = TESTNET_REGISTRY.deployments.find((entry) => entry.deployment === deploymentId) ?? null;
  return {
    botToken: data.TELEGRAM_BOT_TOKEN,
    webhookSecret: data.TELEGRAM_WEBHOOK_SECRET,
    ipSalt: data.IP_HASH_SALT,
    botUsername: data.BOT_USERNAME,
    appOrigin: new URL(data.APP_ORIGIN).origin,
    deploymentId,
    deployment,
    rpcUrls: { 84532: data.BASE_SEPOLIA_RPC ?? BASE_PUBLIC_RPC, 1301: data.UNICHAIN_SEPOLIA_RPC ?? UNICHAIN_PUBLIC_RPC },
  };
}

export function sameSecret(given: string | null, expected: string): boolean {
  if (given === null || given.length !== expected.length) return false;
  let difference = 0;
  for (let index = 0; index < expected.length; index += 1) difference |= given.charCodeAt(index) ^ expected.charCodeAt(index);
  return difference === 0;
}
