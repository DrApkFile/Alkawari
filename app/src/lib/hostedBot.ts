import { z } from "zod";

export type BotCall<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly code: string; readonly message: string };

export type PostJson = (url: string, body: unknown) => Promise<{ readonly status: number; readonly json: unknown }>;

const failure = z.object({ ok: z.literal(false), code: z.string(), message: z.string() }).loose();
const started = z.object({ ok: z.literal(true), code: z.string(), message: z.string(), expiresAt: z.number() }).loose();
const verified = z.object({ ok: z.literal(true), botUrl: z.string().regex(/^https:\/\/t\.me\/[A-Za-z0-9_]{5,32}\?start=[A-Za-z0-9_-]{16,64}$/) }).loose();
const status = z.object({ ok: z.literal(true), state: z.enum(["waiting", "linked", "expired", "unknown"]) }).loose();

export type LinkState = z.infer<typeof status>["state"];

const UNREACHABLE = "Could not reach the Alkawari alert service. Nothing was linked; try again.";

async function call<T>(post: PostJson, url: string, body: unknown, schema: z.ZodType<T>): Promise<BotCall<T>> {
  let reply;
  try {
    reply = await post(url, body);
  } catch {
    return { ok: false, code: "UNREACHABLE", message: UNREACHABLE };
  }
  const good = schema.safeParse(reply.json);
  if (good.success) return { ok: true, value: good.data };
  const bad = failure.safeParse(reply.json);
  if (bad.success) return { ok: false, code: bad.data.code, message: bad.data.message };
  return { ok: false, code: "BAD_REPLY", message: `The alert service answered HTTP ${reply.status} with something unexpected. Nothing was linked.` };
}

export function hostedBotClient(baseUrl: string, post: PostJson) {
  const base = baseUrl.replace(/\/$/, "");
  return {
    start: (wallet: string) => call(post, `${base}/link/start`, { wallet }, started),
    verify: (code: string, signature: string) => call(post, `${base}/link/verify`, { code, signature }, verified),
    status: (code: string) => call(post, `${base}/link/status`, { code }, status),
  };
}

export type HostedBotClient = ReturnType<typeof hostedBotClient>;

export const browserPost: PostJson = async (url, body) => {
  const response = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  let json: unknown;
  try {
    json = await response.json();
  } catch {
    json = null;
  }
  return { status: response.status, json };
};

