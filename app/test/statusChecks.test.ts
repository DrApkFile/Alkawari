import { describe, expect, it } from "vitest";
import { encodeAbiParameters, encodeEventTopics, type Address, type Log } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../src/lib/abi.ts";
import { seenFrom } from "../src/lib/server/status/groqSeen.ts";
import { engineCheck, executorCheck, groqCheck, groqQuotaCheck, lastRunCheck, rpcCheck } from "../src/lib/server/status/judge.ts";
import { buildReport, type StatusIo } from "../src/lib/server/status/report.ts";
import { createQuota } from "../src/lib/server/quota.ts";

const NOW_S = 1_796_272_000n;
const BASE_EXEC: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
const ENGINE: Address = "0x1222F30d72E3f02393De018B0F918891a7e725CE";
const KEY = `0x${"ab".repeat(32)}` as const;

describe("status checks are never blank: red or amber says why", () => {
  it("an unreachable RPC is red with the error; a stale one is amber", () => {
    expect(rpcCheck("Base Sepolia", 84532, { ok: false, error: "fetch failed" }, NOW_S)).toMatchObject({ level: "red", value: "unreachable", reason: expect.stringContaining("fetch failed") as unknown });
    expect(rpcCheck("Base Sepolia", 84532, { ok: true, value: { number: 5n, timestamp: NOW_S - 600n } }, NOW_S)).toMatchObject({ level: "amber", value: "block 5, 10 min ago" });
    expect(rpcCheck("Base Sepolia", 84532, { ok: true, value: { number: 5n, timestamp: NOW_S } }, NOW_S).level).toBe("green");
  });

  it("the executor reserve is shown in ETH with callbacks left at the measured cost, and base units only as raw", () => {
    const check = executorCheck("Base Sepolia", 84532, { ok: true, value: { balance: 94_725_266_800_000n, debt: 0n, reserves: 0n } }, { maxCostWei: 1_366_879_800_000n, n: 4 });
    expect(check).toMatchObject({ level: "amber", value: "0.0000947252668 ETH balance, 0 ETH prepaid, about 69 callbacks at the recorded cost", raw: "balance 94725266800000 wei; reserves 0 wei" });
    expect(check.value).not.toContain("wei");
  });

  it("any executor or engine debt is red; low lREACT is amber; no measured cost is amber, not a guess", () => {
    expect(executorCheck("X", 1, { ok: true, value: { balance: 10n ** 18n, debt: 1n, reserves: 0n } }, { maxCostWei: 1n, n: 1 }).level).toBe("red");
    expect(executorCheck("X", 1, { ok: true, value: { balance: 10n ** 18n, debt: 0n, reserves: 0n } }, null)).toMatchObject({ level: "amber", reason: expect.stringContaining("No measured callback cost") as unknown });
    expect(engineCheck({ ok: true, value: { balance: 118_854_300_000_000_000n, debt: 0n, reserves: 0n } })).toMatchObject({ level: "green", value: "0.1188543 lREACT balance, 0 lREACT prepaid, debt 0" });
    expect(engineCheck({ ok: true, value: { balance: 20_000_000_000_000_000n, debt: 0n, reserves: 0n } }).level).toBe("amber");
    expect(engineCheck({ ok: true, value: { balance: 10n ** 18n, debt: 5n, reserves: 0n } }).level).toBe("red");
  });

  it("Groq: no key and failures are red, 429 is amber; quota comes from the last planning call's headers", () => {
    expect(groqCheck({ kind: "no_key" }).level).toBe("red");
    expect(groqCheck({ kind: "answered", httpStatus: 429, latencyMs: 10 }).level).toBe("amber");
    expect(groqCheck({ kind: "answered", httpStatus: 200, latencyMs: 10 }).level).toBe("green");
    expect(groqQuotaCheck(null, 3, 40, 0)).toMatchObject({ level: "amber", value: "not reported yet; /break today on this server instance: 3 of 40" });
    const headers = new Headers({ "x-ratelimit-remaining-requests": "990", "x-ratelimit-limit-requests": "1000", "x-ratelimit-remaining-tokens": "7800", "x-ratelimit-limit-tokens": "8000" });
    const seen = seenFrom({ status: 200, headers }, 1_000);
    expect(groqQuotaCheck(seen, 0, 40, 61_000).value).toBe("990 of 1000 requests left, 7800 of 8000 tokens left this minute (at the last planning call, 60 s ago); /break today on this server instance: 0 of 40");
    expect(groqQuotaCheck(seenFrom({ status: 429, headers: new Headers() }, 0), 0, 40, 0).level).toBe("red");
  });

  it("A-C08 prepaid credit funds callbacks even with an empty contract balance, but never overrides debt or an unread ledger", () => {
    const funded = { balance: 0n, reserves: 10n ** 18n, debt: 0n };
    expect(executorCheck("Base", 84532, { ok: true, value: funded }, { maxCostWei: 1_000_000_000_000n, n: 4 }).level).toBe("green");
    expect(engineCheck({ ok: true, value: funded }).level).toBe("green");
    expect(engineCheck({ ok: true, value: { ...funded, debt: 1n } }).level).toBe("red");
    expect(executorCheck("Base", 84532, { ok: false, error: "reserves unavailable" }, null)).toMatchObject({ level: "red", value: "not read" });
  });

  it("the last executed run shows its age and the amount in USDC", () => {
    const run = { executedAt: NOW_S - 1_800n, chainName: "Base Sepolia", ruleId: 1n, amountText: "1 USDC", amountRaw: "1000000 base units", txHash: "0xabc" };
    expect(lastRunCheck({ kind: "found", source: "chain", run }, NOW_S)).toMatchObject({ level: "green", value: "30 min ago: rule 1 on Base Sepolia sent 1 USDC" });
    expect(lastRunCheck({ kind: "found", source: "evidence", run: { ...run, executedAt: NOW_S - 200_000n } }, NOW_S).level).toBe("amber");
    expect(lastRunCheck({ kind: "none", searched: "x", recorded: run }, NOW_S).level).toBe("amber");
  });

  it("a rate-limited or failed chain search is amber and names the last run on record; only a misconfigured search is red", () => {
    const run = { executedAt: NOW_S - 1_800n, chainName: "Base Sepolia", ruleId: 1n, amountText: "1 USDC", amountRaw: "1000000 base units", txHash: "0xabc" };
    expect(lastRunCheck({ kind: "limited", reason: "a public RPC rate-limited this server (HTTP 429) after 3 tries with back-off", recorded: run }, NOW_S)).toMatchObject({ level: "amber", reason: expect.stringContaining("HTTP 429") as unknown });
    expect(lastRunCheck({ kind: "unread", error: "HTTP request failed.", recorded: run }, NOW_S)).toMatchObject({ level: "amber", reason: expect.stringContaining("30 min ago: rule 1 on Base Sepolia sent 1 USDC, tx 0xabc") as unknown });
    expect(lastRunCheck({ kind: "failed", error: "no anchor" }, NOW_S).level).toBe("red");
  });

  it("the /break quota reports today's use without spending any", () => {
    const quota = createQuota({ ipWindowMs: 60_000, ipPerWindow: 10, ipPerDay: 10, globalWindowMs: 60_000, globalPerWindow: 10, dailyCap: 40 });
    expect(quota.usedToday(0)).toBe(0);
    quota.take("a", 1_000);
    expect(quota.usedToday(2_000)).toBe(1);
    expect(quota.usedToday(86_400_000 + 1)).toBe(0);
  });
});

function forwardLog(block: bigint): Log {
  const event = ENGINE_EVENTS_ABI.find((item) => item.name === "TriggerForwarded");
  if (event === undefined) throw new Error("abi");
  const topics = encodeEventTopics({ abi: [event], eventName: "TriggerForwarded", args: { chainId: 84532n, executor: BASE_EXEC, ruleId: 1n } });
  const data = encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [KEY, 500_000n]);
  return { address: ENGINE, topics: topics as Log["topics"], data, blockNumber: block, logIndex: 0, transactionHash: `0x${"01".repeat(32)}`, blockHash: `0x${"11".repeat(32)}`, transactionIndex: 0, removed: false };
}

function executedLog(block: bigint): Log {
  const event = EXECUTOR_EVENTS_ABI.find((item) => item.name === "RuleExecuted");
  if (event === undefined) throw new Error("abi");
  const topics = encodeEventTopics({ abi: [event], eventName: "RuleExecuted", args: { ruleId: 1n, triggerKey: KEY } });
  return { address: BASE_EXEC, topics: topics as Log["topics"], data: encodeAbiParameters([{ type: "uint256" }], [1_000_000n]), blockNumber: block, logIndex: 0, transactionHash: `0x${"02".repeat(32)}`, blockHash: `0x${"11".repeat(32)}`, transactionIndex: 0, removed: false };
}

describe("/api/status report", () => {
  it("reads every check and finds the last executed run from the engine's forward on its own chain", async () => {
    const lasnaLatest = 9_921_000n;
    const io: StatusIo = {
      source: (chainId) => ({ getLogs: (query) => Promise.resolve(chainId === 5318007 && query.fromBlock <= 9_920_143n && query.toBlock >= 9_920_143n ? [forwardLog(9_920_143n)] : chainId === 84532 ? [executedLog(query.toBlock)] : []) }),
      latest: (chainId) => Promise.resolve(chainId === 5318007 ? { number: lasnaLatest, timestamp: NOW_S } : { number: 67_270_000n, timestamp: NOW_S }),
      timeOf: (chainId, block) => Promise.resolve(chainId === 5318007 ? NOW_S - (lasnaLatest - block) * 2n : NOW_S - (67_270_000n - block) / 5n),
      balance: () => Promise.resolve(10n ** 17n),
      debt: () => Promise.resolve(0n),
      reserves: () => Promise.resolve(0n),
      groq: () => Promise.resolve({ kind: "answered", httpStatus: 200, latencyMs: 5 }),
      groqSeen: () => null,
      breakUsage: () => ({ used: 0, cap: 40 }),
      nowMs: () => Number(NOW_S) * 1_000,
      measured: () => ({ maxCostWei: 1_000_000_000_000n, n: 4 }),
      hostedHealth: () => Promise.resolve({ kind: "not_configured" } as const),
      sleep: () => Promise.resolve(),
    };
    const report = await buildReport(io);
    expect(report.checks.map((check) => check.id)).toEqual(["groq", "groq-quota", "rpc-1301", "rpc-84532", "rpc-5318007", "engine", "executor-1301", "executor-84532", "last-run", "engine-deployment-2", "notifier", "hosted-bot"]);
    expect(report.checks.find((check) => check.id === "engine-deployment-2")?.title).toBe("Previous deployment 2: engine on Reactive Lasna (retired)");
    expect(report.checks.find((check) => check.id === "notifier")).toMatchObject({ level: "amber", value: "self-run, not observable here" });
    expect(report.checks.every((check) => check.value.length > 0 && check.reason.length > 0)).toBe(true);
    expect(report.checks.find((check) => check.id === "last-run")?.value).toContain("rule 1 on Base Sepolia sent 1 USDC");
    expect(report.overall).toBe("amber");
  });
});
