import { describe, expect, it } from "vitest";
import { encodeAbiParameters, encodeEventTopics, type Address, type Hex, type Log } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../src/lib/abi.ts";
import { LAST_RUN_ANCHOR, parseAnchor, type RunAnchor } from "../src/lib/server/status/anchor.ts";
import { createBudget, isRateLimit } from "../src/lib/server/status/budget.ts";
import { findLastRun, type ChainIo } from "../src/lib/server/status/lastRun.ts";

const LASNA = 5318007;
const BASE = 84532;
const BASE_EXEC: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
const ENGINE: Address = "0x1222F30d72E3f02393De018B0F918891a7e725CE";
const NEW_KEY: Hex = `0x${"cd".repeat(32)}`;
const LASNA_TOP = 9_921_000n;
const BASE_TOP = 67_270_000n;
const NOW_S = 1_796_380_000n;
const LIMITS = { maxRequests: 40, backoffMs: [1, 1], sleep: () => Promise.resolve() };

function anchor(): RunAnchor {
  if (LAST_RUN_ANCHOR === null) throw new Error("evidence/last-run.json did not parse");
  return LAST_RUN_ANCHOR;
}

function log(address: Address, topics: readonly Hex[], data: Hex, block: bigint): Log {
  return { address, topics: topics as Log["topics"], data, blockNumber: block, logIndex: 0, transactionHash: `0x${"02".repeat(32)}`, blockHash: `0x${"11".repeat(32)}`, transactionIndex: 0, removed: false };
}

function forward(block: bigint, key: Hex): Log {
  const event = ENGINE_EVENTS_ABI.filter((item) => item.name === "TriggerForwarded");
  const topics = encodeEventTopics({ abi: event, eventName: "TriggerForwarded", args: { chainId: BigInt(BASE), executor: BASE_EXEC, ruleId: 1n } });
  return log(ENGINE, topics as Hex[], encodeAbiParameters([{ type: "bytes32" }, { type: "uint256" }], [key, 500_000n]), block);
}

function executed(block: bigint): Log {
  const event = EXECUTOR_EVENTS_ABI.filter((item) => item.name === "RuleExecuted");
  const topics = encodeEventTopics({ abi: event, eventName: "RuleExecuted", args: { ruleId: 1n, triggerKey: NEW_KEY } });
  return log(BASE_EXEC, topics as Hex[], encodeAbiParameters([{ type: "uint256" }], [2_000_000n]), block);
}

function chainIo(lasnaLogs: (from: bigint, to: bigint) => Log[], baseLogs: (from: bigint, to: bigint) => Log[], calls: string[] = []): ChainIo {
  return {
    source: (chainId) => ({
      getLogs: (query) => {
        calls.push(`getLogs ${chainId.toString()} ${query.fromBlock.toString()}-${query.toBlock.toString()}`);
        return Promise.resolve(chainId === LASNA ? lasnaLogs(query.fromBlock, query.toBlock) : baseLogs(query.fromBlock, query.toBlock));
      },
    }),
    latest: (chainId) => Promise.resolve(chainId === LASNA ? { number: LASNA_TOP, timestamp: NOW_S } : { number: BASE_TOP, timestamp: NOW_S }),
    timeOf: (chainId, block) => Promise.resolve(chainId === LASNA ? NOW_S - (LASNA_TOP - block) * 2n : NOW_S - (BASE_TOP - block) / 5n),
  };
}

describe("last executed run: a bounded search from the run on record", () => {
  it("finds a newer run from a forward after the anchor, reading only small chunks within each RPC's limit", async () => {
    const calls: string[] = [];
    const at = 9_920_500n;
    const io = chainIo((from, to) => (from <= at && at <= to ? [forward(at, NEW_KEY)] : []), (from, to) => [executed(to - (to - from) / 2n)], calls);
    const read = await findLastRun(io, anchor(), LIMITS);
    expect(read).toMatchObject({ kind: "found", source: "chain", run: { chainName: "Base Sepolia", amountText: "2 USDC" } });
    for (const call of calls) {
      const [, chain, range] = call.split(" ");
      const [from, to] = (range ?? "").split("-").map(BigInt);
      expect((to ?? 0n) - (from ?? 0n) + 1n).toBeLessThanOrEqual(chain === String(LASNA) ? 10_000n : 200n);
    }
    expect(calls.length).toBeLessThan(10);
  });

  it("with no forward since the anchor except its own, reports the run on record without asking the executor", async () => {
    const calls: string[] = [];
    const own = anchor().runs.find((run) => run.chainId === BASE);
    const newest = [...anchor().runs].sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1))[0];
    const io = chainIo((from, to) => (from <= anchor().lasna.block && anchor().lasna.block <= to ? [forward(anchor().lasna.block, own?.triggerKey ?? NEW_KEY)] : []), () => [], calls);
    const read = await findLastRun(io, anchor(), LIMITS);
    expect(read).toMatchObject({ kind: "found", source: "evidence", run: { txHash: newest?.tx } });
    expect(calls.every((call) => call.startsWith(`getLogs ${LASNA.toString()}`))).toBe(true);
  });

  it("A rate limit is retried with back-off, then reported as limited with the run on record, never as red", async () => {
    let tries = 0;
    const limited = Object.assign(new Error("HTTP request failed."), { status: 429 });
    const io: ChainIo = { ...chainIo(() => [], () => []), source: () => ({ getLogs: () => { tries += 1; return Promise.reject(limited); } }) };
    const read = await findLastRun(io, anchor(), { ...LIMITS, backoffMs: [1, 1] });
    expect(read).toMatchObject({ kind: "limited", reason: expect.stringContaining("HTTP 429") as unknown });
    expect(tries).toBe(3);
  });

  it("caps the number of RPC requests per check", async () => {
    const io = chainIo(() => [], () => []);
    const read = await findLastRun(io, anchor(), { ...LIMITS, maxRequests: 1 });
    expect(read).toMatchObject({ kind: "limited", reason: expect.stringContaining("cap of 1 RPC requests") as unknown });
  });

  it("any other RPC failure is unread (amber), and a missing anchor is the only failure", async () => {
    const io: ChainIo = { ...chainIo(() => [], () => []), source: () => ({ getLogs: () => Promise.reject(new Error("HTTP request failed.\nURL: x")) }) };
    expect(await findLastRun(io, anchor(), LIMITS)).toMatchObject({ kind: "unread", error: "HTTP request failed." });
    expect(await findLastRun(io, null, LIMITS)).toMatchObject({ kind: "failed" });
    expect(parseAnchor({ kind: "something else" })).toBeNull();
  });

  it("recognises rate limits by status or message, and spends the budget once per try", async () => {
    expect(isRateLimit(Object.assign(new Error("x"), { status: 429 }))).toBe(true);
    expect(isRateLimit(new Error("Too Many Requests"))).toBe(true);
    expect(isRateLimit(new Error("eth_getLogs is limited to a 200 range"))).toBe(false);
    const budget = createBudget({ maxRequests: 3, backoffMs: [], sleep: () => Promise.resolve() });
    await budget.call(() => Promise.resolve(1));
    expect(budget.used()).toBe(1);
  });
});
