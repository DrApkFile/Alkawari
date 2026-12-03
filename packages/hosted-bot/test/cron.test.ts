import { describe, expect, it } from "vitest";
import type { Address } from "viem";
import { RefusalReason, TriggerKind } from "@alkawari/core";
import { alertExecutorLog, alertFailureLog, onWatchCall } from "../../core/test/alertLogs.ts";
import { runCron } from "../src/scan.ts";
import { BOT_LIMITS } from "../src/limits.ts";
import { CHAIN, chainFake, EXECUTOR, memorySql, scanDeps, telegramFake } from "./fakes.ts";

const ALICE: Address = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const BOB: Address = "0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b";
const CAROL: Address = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const USDC: Address = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
const KEY = `0x${"ab".repeat(32)}`;
const rule = (owner: Address) => ({ owner, triggerKind: TriggerKind.APPROVAL_GIVEN, triggerContract: USDC, actionToken: USDC, recipient: owner }) as const;

async function setup() {
  const sql = memorySql();
  const chain = chainFake();
  chain.rules = { "1": rule(ALICE), "2": rule(BOB), "3": rule(CAROL) };
  await sql.batch([
    { sql: "INSERT INTO links (wallet, chat_id, linked_at) VALUES (?, ?, ?)", params: [ALICE, 111, 1] },
    { sql: "INSERT INTO links (wallet, chat_id, linked_at) VALUES (?, ?, ?)", params: [BOB, 222, 1] },
  ]);
  return { sql, chain, telegram: telegramFake() };
}

const watched = (ruleId: bigint, block: bigint) => alertExecutorLog("Watched", { ruleId, triggerKey: KEY, counterparty: CAROL, value: 1_000_000n, originTx: KEY }, block, EXECUTOR);

describe("H07 the cron reads events since the cursor and messages only linked owners about their own rules", () => {
  it("H07 the first run only sets the cursor at latest minus confirmations and sends nothing", async () => {
    const { sql, chain, telegram } = await setup();
    chain.logs = [watched(1n, 900n)];
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(telegram.sent).toEqual([]);
    expect(await sql.all("SELECT block, latest FROM cursors", [])).toEqual([{ block: 998, latest: 998 }]);
  });

  it("H07 each owner gets only their own events; an unlinked owner's event sends nothing", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_100n;
    chain.logs = [watched(1n, 1_010n), watched(2n, 1_020n), watched(3n, 1_030n), alertExecutorLog("RuleRefused", { ruleId: 2n, triggerKey: KEY, reason: RefusalReason.DAILY_CAP }, 1_040n), alertFailureLog(EXECUTOR, onWatchCall(1n, CAROL), 1_050n)];
    const report = await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(report).toEqual({ ok: true, problems: [], sent: 4 });
    expect(telegram.sent.filter((message) => message.chatId === 111).map((message) => message.text.split(":")[0])).toEqual(["Alkawari rule 1 on Base Sepolia", "Alkawari rule 1 on Base Sepolia"]);
    expect(telegram.sent.filter((message) => message.chatId === 222).map((message) => message.text)).toEqual([
      expect.stringContaining("Alkawari rule 2 on Base Sepolia: you approved"),
      expect.stringContaining("refused a run: DAILY_CAP (the per-day limit is reached). Nothing moved."),
    ]);
    expect(telegram.sent.some((message) => message.text.includes("rule 3"))).toBe(false);
    expect(await sql.all("SELECT block FROM cursors", [])).toEqual([{ block: 1_098 }]);
  });
});

describe("H08 no repeats, and the delay is measured", () => {
  it("H08 a second run over the same blocks sends nothing again; the cursor only moves forward", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_100n;
    chain.logs = [watched(1n, 1_010n)];
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    await sql.batch([{ sql: "UPDATE cursors SET block = ?", params: [990] }]);
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(telegram.sent).toHaveLength(1);
    chain.latest = 1_300n;
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(await sql.all("SELECT block FROM cursors", [])).toEqual([{ block: 1_298 }]);
  });

  it("H08 the sent log keeps the chain timestamp and the send time, read from the log or the block", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_100n;
    chain.withTimestamps = false;
    chain.logs = [watched(1n, 1_010n)];
    await runCron(scanDeps(sql, chain, telegram, 1_795_001_015_000), [CHAIN]);
    expect(chain.calls).toContain("eth_getBlockByNumber");
    expect(await sql.all("SELECT chain_id, block_number, block_timestamp, sent_at_ms, message_id FROM sent", [])).toEqual([
      { chain_id: 84532, block_number: 1_010, block_timestamp: 1_795_001_010, sent_at_ms: 1_795_001_015_000, message_id: 101 },
    ]);
  });

  it("H08 a Telegram 429 leaves the cursor before the event, and the next run sends it", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_100n;
    chain.logs = [watched(1n, 1_010n)];
    telegram.replies.push({ status: 429, body: { ok: false, error_code: 429, parameters: { retry_after: 3 } } });
    const first = await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(first.ok).toBe(false);
    expect(await sql.all("SELECT block FROM cursors", [])).toEqual([{ block: 998 }]);
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(telegram.sent).toHaveLength(1);
  });

  it("H08 a chat that blocked the bot (403) is recorded and does not stall everyone else", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_100n;
    chain.logs = [watched(1n, 1_010n), watched(2n, 1_020n)];
    telegram.replies.push({ status: 403, body: { ok: false, error_code: 403, description: "Forbidden: bot was blocked by the user" } });
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    expect(telegram.sent.map((message) => message.chatId)).toEqual([222]);
    expect(await sql.all("SELECT block FROM cursors", [])).toEqual([{ block: 1_098 }]);
  });
});

describe("H10 a rate-limited RPC falls back to the next endpoint", () => {
  it("H10 a 429 from the first endpoint is retried on the second, and every endpoint limited fails the run with the statuses", async () => {
    const { sql, chain, telegram } = await setup();
    chain.limitedUrls = ["https://rpc.test/base"];
    expect((await runCron(scanDeps(sql, chain, telegram), [CHAIN])).ok).toBe(true);
    chain.limitedUrls = ["https://rpc.test/base", "https://rpc.test/fallback"];
    expect((await runCron(scanDeps(sql, chain, telegram), [CHAIN])).problems).toEqual(["Base Sepolia: RpcFailure: eth_blockNumber failed on every endpoint (HTTP 429, 429); retried next run"]);
  });
});

describe("H09 one run stays inside the free plan's subrequest limit", () => {
  it("H09 a long catch-up uses at most the budget and resumes next run", async () => {
    const { sql, chain, telegram } = await setup();
    await runCron(scanDeps(sql, chain, telegram), [CHAIN]);
    chain.latest = 1_000_000n;
    const deps = scanDeps(sql, chain, telegram);
    await runCron(deps, [CHAIN]);
    expect(deps.budget.spent).toBeLessThanOrEqual(BOT_LIMITS.CRON_SUBREQUEST_BUDGET);
    expect(BOT_LIMITS.CRON_SUBREQUEST_BUDGET + 1).toBeLessThan(BOT_LIMITS.FREE_SUBREQUESTS_PER_INVOCATION);
    expect(await sql.all("SELECT block FROM cursors", [])).toEqual([{ block: 998 + BOT_LIMITS.MAX_CHUNKS_PER_CHAIN_PER_RUN * 200 }]);
  });
});
