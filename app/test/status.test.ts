import { describe, expect, it } from "vitest";
import type { Log } from "viem";
import { decodeRuleLogs, type RuleEvent } from "../src/lib/status/events.ts";
import { mapStatus, refusalReasonName, type StatusInput } from "../src/lib/status/mapStatus.ts";
import { chunksNewestFirst, scanChunks, blockAtOrBefore, type LogSource } from "../src/lib/status/scan.ts";
import { created, ENGINE, EXECUTOR, KEY, makeLog, onTriggerPayload, PROXY } from "./logs.ts";

const LASNA = 5318007;
const BASE = 84532;
const REF = { deployment: 2, chainId: BASE, executor: EXECUTOR, ruleId: 3n };
const EXPIRES = 1_798_000_000n;
const NOW = 1_795_830_000n;
const OK = { ok: true, complete: true };

function executorEvents(logs: readonly Log[]): RuleEvent[] {
  return decodeRuleLogs(logs, BASE, REF, "executor");
}

function engineEvents(logs: readonly Log[]): RuleEvent[] {
  return decodeRuleLogs(logs, LASNA, REF, "engine");
}

function status(events: readonly RuleEvent[], overrides: Partial<StatusInput> = {}) {
  return mapStatus({ events, executorScan: OK, engineScan: OK, latestTimestamp: NOW, ...overrides }, LASNA, { trigger: null, action: null, triggerKind: null });
}

describe("chain events to rule status", () => {
  it("shows Active and Waiting for engine for a created rule the engine hasn't registered yet", () => {
    const result = status(executorEvents([created(3n, 10n, EXPIRES)]));
    expect(result.lifecycle).toBe("Active");
    expect(result.watching).toBe("Waiting for engine");
    expect(result.expiresAt).toBe(EXPIRES);
  });

  it("shows Watching after RuleRegistered on Lasna, and counts forwards, executions and refusals", () => {
    const events = [
      ...executorEvents([
        created(3n, 10n, EXPIRES),
        makeLog(EXECUTOR, "RuleExecuted", { ruleId: 3n, triggerKey: KEY, amount: 1_000_000n }, 20n),
        makeLog(EXECUTOR, "RuleRefused", { ruleId: 3n, triggerKey: KEY, reason: 8 }, 30n),
      ]),
      ...engineEvents([
        makeLog(ENGINE, "RuleRegistered", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n, triggerKind: 1n }, 5n),
        makeLog(ENGINE, "TriggerForwarded", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n, triggerKey: KEY, observedAmount: 500_000n }, 6n),
      ]),
    ];
    const result = status(events);
    expect(result.watching).toBe("Watching");
    expect(result.counts).toEqual({ executed: 1, refused: 1, alerts: 0, forwarded: 1, failures: 0 });
    expect(result.executorTimeline.map((row) => row.title)).toEqual(["Rule created", "Executed (RuleExecuted)", "Refused: DAILY_CAP"]);
    expect(result.engineTimeline.map((row) => row.title)).toEqual(["Engine is watching (RuleRegistered)", "Trigger forwarded by the engine"]);
  });

  it.each([
    [7, "PER_RUN_CAP"], [3, "RULE_PAUSED"], [9, "INSUFFICIENT_ALLOWANCE"], [12, "AMOUNT_ZERO"], [99, "unknown reason 99"],
  ])("names refusal reason %i as %s", (reason, name) => {
    expect(refusalReasonName(reason)).toBe(name);
  });

  it("follows pause, resume and pause in log order, and ends at Cancelled", () => {
    const pausedAgain = executorEvents([
      created(3n, 10n, EXPIRES),
      makeLog(EXECUTOR, "RulePaused", { ruleId: 3n }, 11n),
      makeLog(EXECUTOR, "RuleResumed", { ruleId: 3n }, 12n),
      makeLog(EXECUTOR, "RulePaused", { ruleId: 3n }, 13n),
    ]);
    expect(status(pausedAgain).lifecycle).toBe("Paused");
    expect(status([...pausedAgain, ...executorEvents([makeLog(EXECUTOR, "RuleCancelled", { ruleId: 3n }, 14n)])]).lifecycle).toBe("Cancelled");
  });

  it("shows Expired once the latest block time passes expiresAt", () => {
    expect(status(executorEvents([created(3n, 10n, NOW)])).lifecycle).toBe("Expired");
  });

  it("shows Not watching for RuleNotRegistered and No longer watching for RuleUnregistered", () => {
    const base = executorEvents([created(3n, 10n, EXPIRES)]);
    const notRegistered = engineEvents([makeLog(ENGINE, "RuleNotRegistered", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n, triggerKind: 1n }, 5n)]);
    expect(status([...base, ...notRegistered]).watching).toBe("Not watching");
    const dropped = engineEvents([
      makeLog(ENGINE, "RuleRegistered", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n, triggerKind: 1n }, 5n),
      makeLog(ENGINE, "RuleUnregistered", { chainId: 84532n, executor: EXECUTOR, ruleId: 3n }, 9n),
    ]);
    expect(status([...base, ...dropped]).watching).toBe("No longer watching");
  });

  it("counts the proxy's CallbackFailure only when its payload calls onTrigger for this rule on this executor", () => {
    const logs = [
      created(3n, 10n, EXPIRES),
      makeLog(PROXY, "CallbackFailure", { target: EXECUTOR, payload: onTriggerPayload(3n) }, 20n),
      makeLog(PROXY, "CallbackFailure", { target: EXECUTOR, payload: onTriggerPayload(4n) }, 21n),
      makeLog(PROXY, "CallbackFailure", { target: ENGINE, payload: onTriggerPayload(3n) }, 22n),
    ];
    const result = status(executorEvents(logs));
    expect(result.counts.failures).toBe(1);
    expect(result.executorTimeline.at(-1)?.title).toBe("Callback failed at the proxy (CallbackFailure)");
  });

  it("ignores other rules' events, and engine events for another executor or chain", () => {
    const events = [
      ...executorEvents([created(3n, 10n, EXPIRES), makeLog(EXECUTOR, "RuleExecuted", { ruleId: 4n, triggerKey: KEY, amount: 1n }, 20n)]),
      ...engineEvents([
        makeLog(ENGINE, "RuleRegistered", { chainId: 1301n, executor: EXECUTOR, ruleId: 3n, triggerKind: 1n }, 5n),
        makeLog(ENGINE, "RuleRegistered", { chainId: 84532n, executor: ENGINE, ruleId: 3n, triggerKind: 1n }, 6n),
      ]),
    ];
    const result = status(events);
    expect(result.counts.executed).toBe(0);
    expect(result.watching).toBe("Waiting for engine");
  });

  it("shows — rather than a guess when a chain read failed", () => {
    const result = status(executorEvents([created(3n, 10n, EXPIRES)]), { executorScan: { ok: false, complete: false }, engineScan: { ok: false, complete: false } });
    expect(result.lifecycle).toBe("—");
    expect(result.watching).toBe("—");
  });

  it("says the rule was not found in the scanned blocks when older blocks were not read", () => {
    expect(status([], { executorScan: { ok: true, complete: false }, engineScan: null }).lifecycle).toBe("Not found in the scanned blocks");
    expect(status([], { engineScan: null }).lifecycle).toBe("Not found");
    expect(status([], { engineScan: null }).watching).toBe("—");
  });
});

describe("chunked log scanning", () => {
  it("splits a block range newest first into chunks within the RPC's range limit", () => {
    expect(chunksNewestFirst(0n, 449n, 200n, 10)).toEqual([
      { fromBlock: 250n, toBlock: 449n }, { fromBlock: 50n, toBlock: 249n }, { fromBlock: 0n, toBlock: 49n },
    ]);
    expect(chunksNewestFirst(0n, 2_999n, 1_000n, 2)).toEqual([{ fromBlock: 2_000n, toBlock: 2_999n }, { fromBlock: 1_000n, toBlock: 1_999n }]);
  });

  it("keeps only the contiguous newest chunks when one chunk fails, and reports the failed chunk", async () => {
    const requested: bigint[] = [];
    const source: LogSource = {
      getLogs: (query) => {
        requested.push(query.fromBlock);
        return query.fromBlock === 50n ? Promise.reject(new Error("range too large")) : Promise.resolve([created(3n, query.toBlock, EXPIRES)]);
      },
    };
    const result = await scanChunks(source, { address: [EXECUTOR], topics: [] }, chunksNewestFirst(0n, 449n, 200n, 10));
    expect(result.ok).toBe(false);
    expect(result.failedChunk).toEqual({ fromBlock: 50n, toBlock: 249n });
    expect(result.scannedFrom).toBe(250n);
    expect(result.scannedTo).toBe(449n);
    expect(result.logs).toHaveLength(1);
  });

  it("finds the last block at or before a timestamp by binary search", async () => {
    const times = (block: bigint) => Promise.resolve(1_000n + block * 3n);
    expect(await blockAtOrBefore(1_030n, 0n, 100n, times)).toBe(10n);
    expect(await blockAtOrBefore(1_031n, 0n, 100n, times)).toBe(10n);
  });
});
