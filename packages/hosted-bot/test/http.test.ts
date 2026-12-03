import { describe, expect, it } from "vitest";
import { handleRequest, type HttpDeps } from "../src/http.ts";
import { BOT_LIMITS } from "../src/limits.ts";
import { config, memorySql, ORIGIN, SECRET } from "./fakes.ts";

const WALLET = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const NOW_MS = 1_795_000_000_000;

function deps(): HttpDeps {
  let counter = 0;
  return { sql: memorySql(), config: config(), nowMs: () => NOW_MS, random: (bytes) => { counter += 1; bytes.fill(counter); } };
}

function post(path: string, body: unknown, headers: Record<string, string> = {}): Request {
  return new Request(`https://bot.test${path}`, { method: "POST", headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body) });
}

const START = { Origin: ORIGIN, "CF-Connecting-IP": "203.0.113.7" };
const TG_UPDATE = { update_id: 1, message: { message_id: 1, chat: { id: 42, type: "private" }, text: "/stop" } };

describe("H04 the Telegram webhook needs the secret-token header", () => {
  it("H04 no header and a wrong header are rejected with 401 before the body is read", async () => {
    const shared = deps();
    expect((await handleRequest(post("/telegram", TG_UPDATE), shared)).status).toBe(401);
    expect((await handleRequest(post("/telegram", TG_UPDATE, { "X-Telegram-Bot-Api-Secret-Token": `${SECRET}x` }), shared)).status).toBe(401);
    expect((await handleRequest(post("/telegram", TG_UPDATE, { "X-Telegram-Bot-Api-Secret-Token": "short" }), shared)).status).toBe(401);
  });

  it("H04 the right secret gets the reply as a webhook answer", async () => {
    const response = await handleRequest(post("/telegram", TG_UPDATE, { "X-Telegram-Bot-Api-Secret-Token": SECRET }), deps());
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ method: "sendMessage", chat_id: 42, text: "No wallet is linked to this chat. Nothing changed." });
  });
});

describe("H05 link endpoints answer only the app's origin, and starts are rate-limited per IP", () => {
  it("H05 another origin gets 403 and no CORS header; the app's origin gets its own origin back", async () => {
    const other = await handleRequest(post("/link/start", { wallet: WALLET }, { ...START, Origin: "https://evil.example" }), deps());
    expect(other.status).toBe(403);
    expect(other.headers.get("Access-Control-Allow-Origin")).toBeNull();
    const ok = await handleRequest(post("/link/start", { wallet: WALLET }, START), deps());
    expect(ok.status).toBe(200);
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe(ORIGIN);
  });

  it("H05 the start after the per-window maximum from one IP is refused; another IP still gets a code", async () => {
    const shared = deps();
    const statuses: number[] = [];
    for (let attempt = 0; attempt <= BOT_LIMITS.RATE_MAX_STARTS_PER_WINDOW; attempt += 1) statuses.push((await handleRequest(post("/link/start", { wallet: WALLET }, START), shared)).status);
    expect(statuses).toEqual([...Array.from({ length: BOT_LIMITS.RATE_MAX_STARTS_PER_WINDOW }, () => 200), 429]);
    expect((await handleRequest(post("/link/start", { wallet: WALLET }, { ...START, "CF-Connecting-IP": "198.51.100.9" }), shared)).status).toBe(200);
  });

  it("H05 the rate-limit table holds salted hashes, not IP addresses", async () => {
    const shared = deps();
    await handleRequest(post("/link/start", { wallet: WALLET }, START), shared);
    expect(JSON.stringify(await shared.sql.all("SELECT * FROM rate_limits", []))).not.toContain("203.0.113.7");
  });

  it("H05 the status of an unknown code says unknown and reveals no wallet", async () => {
    const response = await handleRequest(post("/link/status", { code: "A".repeat(22) }, { Origin: ORIGIN }), deps());
    expect(await response.json()).toEqual({ ok: true, state: "unknown" });
  });
});

describe("H06 /health shows the last run, the lag and counts, never a wallet or chat", () => {
  it("H06 after linking, health has a count but no wallet and no chat ID", async () => {
    const shared = deps();
    await shared.sql.batch([
      { sql: "INSERT INTO links (wallet, chat_id, linked_at) VALUES (?, ?, ?)", params: [WALLET, 987_654_321, 1] },
      { sql: "INSERT INTO cursors (chain_id, block, latest, updated_at) VALUES (?, ?, ?, ?)", params: [84532, 990, 1_000, NOW_MS] },
      { sql: "INSERT INTO runs (id, last_run_at_ms, last_ok, last_problem) VALUES (1, ?, 1, NULL)", params: [NOW_MS] },
    ]);
    const body: unknown = await (await handleRequest(new Request("https://bot.test/health"), shared)).json();
    expect(body).toMatchObject({ lastRunOk: true, chains: [{ chainId: 84532, lagBlocks: 10, lagSeconds: 2 }], counts: { linkedWallets: 1, sentLast24h: 0 }, cronInterval: "* * * * *" });
    expect(JSON.stringify(body).toLowerCase()).not.toContain(WALLET.toLowerCase().slice(2));
    expect(JSON.stringify(body)).not.toContain("987654321");
  });
});
