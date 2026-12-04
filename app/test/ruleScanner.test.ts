import { describe, expect, it } from "vitest";
import type { Address, Log } from "viem";
import { blockNear, chunksOldestFirst } from "../src/lib/status/scan.ts";
import { caughtUp, initialState, MAX_CHUNKS_PER_PASS, refresh, type ScannerIo, type ScannerState } from "../src/lib/status/ruleScanner.ts";
import { makeLog, KEY, OWNER } from "./logs.ts";

const BASE = 84532;
const LASNA = 5318007;
const EXECUTOR: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
const DEPLOY = 66_958_561n;
const LASNA_DEPLOY = 9_865_649n;
const AGE_BLOCKS = 400_000n;
const CREATED_AT_BLOCK = DEPLOY + 50n;
const HEAD = CREATED_AT_BLOCK + AGE_BLOCKS;
const RUN_BLOCK = HEAD - 100n;
const T0 = 1_796_000_000n;
const BASE_BLOCKS_PER_SECOND = 5n;
const LASNA_HEAD = LASNA_DEPLOY + 100_000n;
const REF = { deployment: 3, chainId: BASE, executor: EXECUTOR, ruleId: 1n };

const baseTime = (block: bigint) => T0 + (block - DEPLOY) / BASE_BLOCKS_PER_SECOND;
const lasnaTime = (block: bigint) => T0 + (block - LASNA_DEPLOY);

interface Calls {
  readonly ranges: { readonly chainId: number; readonly from: bigint; readonly to: bigint }[];
  readonly times: { readonly chainId: number; readonly block: bigint }[];
}

function fakeIo(calls: Calls): ScannerIo {
  const created = makeLog(EXECUTOR, "RuleCreated", {
    ruleId: 1n, owner: OWNER, triggerKind: 1, triggerChainId: 84532n, triggerContract: EXECUTOR, topic1: 0n, topic2: 0n, minAmount: 0n, everySeconds: 0n, firstRunAt: 0n, expiresAt: T0 + 10_000_000n,
  }, CREATED_AT_BLOCK);
  const executed = makeLog(EXECUTOR, "RuleExecuted", { ruleId: 1n, triggerKey: KEY, amount: 1_000_000n }, RUN_BLOCK);
  return {
    source: (chainId) => ({
      getLogs: (query) => {
        calls.ranges.push({ chainId, from: query.fromBlock, to: query.toBlock });
        const logs: Log[] = chainId === BASE ? [created, executed].filter((log) => (log.blockNumber ?? 0n) >= query.fromBlock && (log.blockNumber ?? 0n) <= query.toBlock) : [];
        return Promise.resolve(logs);
      },
    }),
    latest: (chainId) => Promise.resolve(chainId === LASNA ? { number: LASNA_HEAD, timestamp: lasnaTime(LASNA_HEAD) } : { number: HEAD, timestamp: baseTime(HEAD) }),
    timeOf: (chainId, block) => {
      calls.times.push({ chainId, block });
      return Promise.resolve(chainId === LASNA ? lasnaTime(block) : baseTime(block));
    },
    createdAt: () => Promise.resolve(baseTime(CREATED_AT_BLOCK)),
  };
}

function names(state: ScannerState): string[] {
  return state.events.map((event) => event.name);
}

describe("rule pages for a rule created more than 300k blocks ago", () => {
  it("R300K with the link's block hint, the first pass finds RuleCreated, every read stays within the RPC's range, and catching up reaches the newest run", async () => {
    const calls: Calls = { ranges: [], times: [] };
    const io = fakeIo(calls);
    let state = await refresh(io, initialState(REF, CREATED_AT_BLOCK));
    expect(names(state)).toContain("RuleCreated");
    expect(calls.ranges.filter((range) => range.chainId === BASE)).toHaveLength(MAX_CHUNKS_PER_PASS);
    let passes = 1;
    while (!caughtUp(state)) {
      state = await refresh(io, state);
      passes += 1;
    }
    expect(names(state)).toContain("RuleExecuted");
    expect(passes).toBe(Math.ceil(Number(AGE_BLOCKS + 1n) / 200 / MAX_CHUNKS_PER_PASS));
    for (const range of calls.ranges) expect(range.to - range.from + 1n).toBeLessThanOrEqual(range.chainId === BASE ? 200n : 10_000n);
    expect(state.executor.scannedFrom).toBe(CREATED_AT_BLOCK);
    expect(state.executor.scannedTo).toBe(HEAD);
  });

  it("R300K without a hint, the floor comes from getRule's createdAt in a few block reads and sits just before the creation block", async () => {
    const calls: Calls = { ranges: [], times: [] };
    const state = await refresh(fakeIo(calls), initialState(REF, null));
    expect(names(state)).toContain("RuleCreated");
    expect(state.executor.floor).toBeLessThanOrEqual(CREATED_AT_BLOCK);
    expect(CREATED_AT_BLOCK - state.executor.floor).toBeLessThanOrEqual(60n * BASE_BLOCKS_PER_SECOND + 1n);
    expect(calls.times.filter((call) => call.chainId === BASE).length).toBeLessThanOrEqual(4);
    expect(calls.times.filter((call) => call.chainId === LASNA).length).toBeLessThanOrEqual(4);
  });
});

describe("chunks and block search", () => {
  it("splits a range oldest first into chunks within the RPC's limit", () => {
    expect(chunksOldestFirst(0n, 449n, 200n, 10)).toEqual([{ fromBlock: 0n, toBlock: 199n }, { fromBlock: 200n, toBlock: 399n }, { fromBlock: 400n, toBlock: 449n }]);
    expect(chunksOldestFirst(0n, 2_999n, 1_000n, 2)).toEqual([{ fromBlock: 0n, toBlock: 999n }, { fromBlock: 1_000n, toBlock: 1_999n }]);
  });

  it("finds a block at or before a time when block times are uneven, and falls back to the low end", async () => {
    const times = (block: bigint) => Promise.resolve(block < 500n ? 1_000n + block * 2n : 2_000n + (block - 500n));
    const found = await blockNear(2_300n, { number: 0n, timestamp: 1_000n }, { number: 1_000n, timestamp: 2_500n }, 10n, times);
    expect(await times(found)).toBeLessThanOrEqual(2_300n);
    expect(2_300n - (await times(found))).toBeLessThanOrEqual(60n);
    expect(await blockNear(900n, { number: 0n, timestamp: 1_000n }, { number: 1_000n, timestamp: 2_500n }, 10n, times)).toBe(0n);
  });
});
