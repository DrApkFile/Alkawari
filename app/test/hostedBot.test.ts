import { describe, expect, it } from "vitest";
import { hostedBotClient, type PostJson } from "../src/lib/hostedBot.ts";
import { LINK_POLL_MS, runLinkFlow, type LinkStep } from "../src/lib/linkFlow.ts";
import { hostedBotCheck } from "../src/lib/server/status/hostedBot.ts";
import { hostedBotUrl } from "../src/lib/server/hostedBotUrl.ts";

const WALLET = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const CODE = "AbCdEfGhIjKlMnOpQrStUv";
const BOT_URL = `https://t.me/alkawari_alerts_bot?start=${CODE}`;
const NOW = 1_795_000_000_000;

function service(statuses: string[], verifyReply: unknown = { ok: true, botUrl: BOT_URL }): { post: PostJson; calls: string[] } {
  const calls: string[] = [];
  const post: PostJson = (url) => {
    const path = new URL(url).pathname;
    calls.push(path);
    if (path === "/link/start") return Promise.resolve({ status: 200, json: { ok: true, code: CODE, message: "Alkawari: send my rule alerts to Telegram.", expiresAt: 1 } });
    if (path === "/link/verify") return Promise.resolve({ status: 200, json: verifyReply });
    return Promise.resolve({ status: 200, json: { ok: true, state: statuses.shift() ?? "waiting" } });
  };
  return { post, calls };
}

function flow(post: PostJson, signOk = true) {
  const steps: LinkStep[] = [];
  const opened: string[] = [];
  let now = NOW;
  const deps = {
    client: hostedBotClient("https://bot.test/", post),
    sign: () => Promise.resolve(signOk ? { ok: true as const, value: "0xsig" } : { ok: false as const, message: "You declined to sign the message in your wallet. Nothing was sent." }),
    open: (url: string) => { opened.push(url); },
    wait: (ms: number) => { now += ms; return Promise.resolve(); },
    nowMs: () => now,
    report: (step: LinkStep) => { steps.push(step); },
  };
  return { deps, steps, opened };
}

describe("the Get alerts on Telegram flow", () => {
  it("goes requesting → signing → verifying → waiting → linked and opens the bot link", async () => {
    const { post, calls } = service(["waiting", "linked"]);
    const { deps, steps, opened } = flow(post);
    expect(await runLinkFlow(deps, WALLET)).toEqual({ phase: "linked" });
    expect(steps.map((step) => step.phase)).toEqual(["requesting", "signing", "verifying", "waiting", "linked"]);
    expect(opened).toEqual([BOT_URL]);
    expect(calls).toEqual(["/link/start", "/link/verify", "/link/status", "/link/status"]);
  });

  it("a declined signature fails with the wallet's reason and never calls verify", async () => {
    const { post, calls } = service([]);
    const { deps } = flow(post, false);
    expect(await runLinkFlow(deps, WALLET)).toEqual({ phase: "failed", reason: "You declined to sign the message in your wallet. Nothing was sent." });
    expect(calls).toEqual(["/link/start"]);
  });

  it("a refused signature shows the service's reason, such as EOAs only", async () => {
    const { post } = service([], { ok: false, code: "WRONG_SIGNER", message: "Smart-contract wallets are not supported." });
    expect(await runLinkFlow(flow(post).deps, WALLET)).toEqual({ phase: "failed", reason: "Smart-contract wallets are not supported." });
  });

  it("a bot link to any other host is not opened", async () => {
    const { post } = service([], { ok: true, botUrl: "https://evil.example/?start=x" });
    const { deps, opened } = flow(post);
    expect((await runLinkFlow(deps, WALLET)).phase).toBe("failed");
    expect(opened).toEqual([]);
  });

  it("an expired code ends the wait with a reason", async () => {
    const { post } = service(["waiting", "expired"]);
    const result = await runLinkFlow(flow(post).deps, WALLET);
    expect(result).toEqual({ phase: "failed", reason: "The code expired before Telegram confirmed the link. Nothing was linked; start again." });
    expect(LINK_POLL_MS).toBeGreaterThan(0);
  });
});

describe("/status hosted bot check", () => {
  const health = (overrides: Record<string, unknown> = {}) => ({
    kind: "alkawari-hosted-bot-health", deployment: 3, deploymentFound: true, lastRunAt: new Date(NOW - 30_000).toISOString(), lastRunOk: true, lastProblem: null,
    chains: [{ chainId: 84532, lagBlocks: 10, lagSeconds: 2 }], counts: { linkedWallets: 1, sentLast24h: 0 }, ...overrides,
  });

  it("is green when the last run is recent, clean and caught up", () => {
    expect(hostedBotCheck({ kind: "read", body: health() }, NOW)).toMatchObject({ level: "green", value: "ran 30 s ago" });
  });

  it("is amber with its reason when not configured, stale, failing, lagging or unreadable", () => {
    expect(hostedBotCheck({ kind: "not_configured" }, NOW)).toMatchObject({ level: "amber", value: "not configured" });
    expect(hostedBotCheck({ kind: "read", body: health({ lastRunAt: new Date(NOW - 600_000).toISOString() }) }, NOW)).toMatchObject({ level: "amber", value: "last run 10 min ago" });
    expect(hostedBotCheck({ kind: "read", body: health({ lastRunOk: false, lastProblem: "Base Sepolia: RpcFailure; retried next run" }) }, NOW)).toMatchObject({ level: "amber", reason: "Base Sepolia: RpcFailure; retried next run" });
    expect(hostedBotCheck({ kind: "read", body: health({ chains: [{ chainId: 84532, lagBlocks: 9_000, lagSeconds: 1_800 }] }) }, NOW)).toMatchObject({ level: "amber", value: "behind on chain 84532" });
    expect(hostedBotCheck({ kind: "read", body: health({ deploymentFound: false }) }, NOW)).toMatchObject({ level: "amber", value: "waiting for its deployment" });
    expect(hostedBotCheck({ kind: "unreachable", error: "TimeoutError" }, NOW)).toMatchObject({ level: "amber", value: "not checked" });
    expect(hostedBotCheck({ kind: "read", body: { hello: 1 } }, NOW)).toMatchObject({ level: "amber", value: "not checked" });
  });
});

describe("HOSTED_BOT_URL", () => {
  it("is read from the server env, trimmed of a trailing slash; missing or not a URL turns the panel off", () => {
    expect(hostedBotUrl({ HOSTED_BOT_URL: "https://bot.example.workers.dev/" })).toBe("https://bot.example.workers.dev");
    expect(hostedBotUrl({})).toBeNull();
    expect(hostedBotUrl({ HOSTED_BOT_URL: "javascript:alert(1)" })).toBeNull();
  });
});
