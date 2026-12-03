import { BOT_LIMITS } from "./limits.ts";
import type { BotConfig } from "./config.ts";
import { sameSecret } from "./config.ts";
import { readHealth } from "./health.ts";
import { linkStatus, startLink, verifyLink, type LinkResult } from "./link.ts";
import { allowStart } from "./rateLimit.ts";
import type { Sql } from "./sql.ts";
import { handleUpdate } from "./webhook.ts";

export interface HttpDeps {
  readonly sql: Sql;
  readonly config: BotConfig;
  readonly nowMs: () => number;
  readonly random: (bytes: Uint8Array<ArrayBuffer>) => void;
}

const SECRET_HEADER = "X-Telegram-Bot-Api-Secret-Token";
const MAX_BODY_BYTES = 4_096;

function cors(config: BotConfig): Record<string, string> {
  return { "Access-Control-Allow-Origin": config.appOrigin, "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "content-type", "Access-Control-Max-Age": "600", Vary: "Origin" };
}

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store", ...headers } });
}

async function readJson(request: Request): Promise<unknown> {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function linkReply<T>(result: LinkResult<T>, headers: Record<string, string>): Response {
  if (result.ok) return json(200, { ok: true, ...result.value }, headers);
  return json(result.code === "BAD_REQUEST" ? 400 : 409, { ok: false, code: result.code, message: result.message }, headers);
}

async function linkRoute(request: Request, path: string, deps: HttpDeps): Promise<Response> {
  if (request.headers.get("Origin") !== deps.config.appOrigin) return json(403, { ok: false, code: "ORIGIN", message: "This endpoint only answers the Alkawari app." });
  const headers = cors(deps.config);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
  if (request.method !== "POST") return json(405, { ok: false, code: "METHOD", message: "Use POST." }, headers);
  const nowSeconds = Math.floor(deps.nowMs() / 1_000);
  const body = await readJson(request);
  if (path === "/link/start") {
    const ip = request.headers.get("CF-Connecting-IP");
    if (ip === null) return json(400, { ok: false, code: "BAD_REQUEST", message: "No client address. Nothing was linked." }, headers);
    if (!(await allowStart(deps.sql, ip, deps.config.ipSalt, nowSeconds))) {
      return json(429, { ok: false, code: "RATE_LIMITED", message: `Too many link attempts from this network. Try again in ${BOT_LIMITS.RATE_WINDOW_SECONDS / 60} minutes. Nothing was linked.` }, headers);
    }
    return linkReply(await startLink(deps.sql, body, nowSeconds, deps.random), headers);
  }
  if (path === "/link/verify") return linkReply(await verifyLink(deps.sql, body, nowSeconds, deps.config.botUsername), headers);
  if (path === "/link/status") return linkReply(await linkStatus(deps.sql, body, nowSeconds), headers);
  return json(404, { ok: false, code: "NOT_FOUND", message: "No such endpoint." }, headers);
}

export async function handleRequest(request: Request, deps: HttpDeps): Promise<Response> {
  const path = new URL(request.url).pathname;
  if (path.startsWith("/link/")) return linkRoute(request, path, deps);
  if (path === "/telegram") {
    if (request.method !== "POST" || !sameSecret(request.headers.get(SECRET_HEADER), deps.config.webhookSecret)) return new Response("unauthorized", { status: 401 });
    const reply = await handleUpdate(deps.sql, await readJson(request), Math.floor(deps.nowMs() / 1_000));
    return reply === null ? new Response(null, { status: 200 }) : json(200, reply);
  }
  if (path === "/health" && request.method === "GET") {
    const deployment = deps.config.deployment;
    return json(200, await readHealth(deps.sql, deps.config.deploymentId, deployment !== null, deps.nowMs()));
  }
  return json(404, { ok: false, code: "NOT_FOUND", message: "No such endpoint." });
}
