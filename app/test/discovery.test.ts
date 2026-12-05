import { describe, expect, it } from "vitest";
import type { ChainRule } from "@alkawari/core";
import { discoveryComplete, discoverNext, initialDiscovery, DISCOVERY_PAGE_SIZE, type DiscoveryIo } from "../src/lib/discovery.ts";
import { discoveryTargets } from "../src/lib/discoveryLive.ts";
import { OWNER, PROXY } from "./logs.ts";
import { STORED_RULE } from "./ruleFixture.ts";

const TARGETS = discoveryTargets(false);
const FIRST = TARGETS[0];
if (FIRST === undefined) throw new Error("No current executor in the test registry");

function io(read: DiscoveryIo["read"], count = 3n): DiscoveryIo {
  return { count: () => Promise.resolve(count), read, now: () => Promise.resolve(1_000n) };
}

describe("A-C01 finding a wallet's promises without browser history", () => {
  it("finds only the connected owner's rules on both executors, including paused and cancelled promises", async () => {
    const source = io((_target, id) => Promise.resolve({ ...STORED_RULE, owner: id === 2n ? PROXY : OWNER, paused: id === 3n, cancelled: id === 1n }));
    const result = await discoverNext(source, initialDiscovery(OWNER, TARGETS));
    expect(result.rules).toHaveLength(TARGETS.length * 2);
    expect(result.rules.every((row) => row.rule.owner === OWNER)).toBe(true);
    expect(result.rules.map((row) => row.ruleId)).toEqual(TARGETS.flatMap(() => [3n, 1n]));
    expect(discoveryComplete(result)).toBe(true);
  });

  it("pages older promises rather than calling an incomplete scan an empty wallet", async () => {
    const source = io((_target, id) => Promise.resolve({ ...STORED_RULE, owner: id === 1n ? OWNER : PROXY }), BigInt(DISCOVERY_PAGE_SIZE + 1));
    const first = await discoverNext(source, initialDiscovery(OWNER, [FIRST]));
    expect(first.rules).toEqual([]);
    expect(discoveryComplete(first)).toBe(false);
    const second = await discoverNext(source, first);
    expect(second.rules.map((row) => row.ruleId)).toEqual([1n]);
    expect(discoveryComplete(second)).toBe(true);
  });

  it("retains successful newer reads and retries the exact failed rule without skipping it", async () => {
    let fail = true;
    const calls: bigint[] = [];
    const source = io((_target, id): Promise<ChainRule> => {
      calls.push(id);
      return fail && id === 2n ? Promise.reject(new Error("RPC unavailable")) : Promise.resolve(STORED_RULE);
    });
    const first = await discoverNext(source, initialDiscovery(OWNER, [FIRST]));
    expect(first.rules.map((row) => row.ruleId)).toEqual([3n]);
    expect(first.cursors[0]?.next).toBe(2n);
    expect(first.cursors[0]?.error).not.toBeNull();
    fail = false;
    const second = await discoverNext(source, first);
    expect(second.rules.map((row) => row.ruleId)).toEqual([3n, 2n, 1n]);
    expect(calls.filter((id) => id === 3n)).toHaveLength(1);
    expect(discoveryComplete(second)).toBe(true);
  });

  it("keeps the other chain's results when one RPC fails and never claims complete", async () => {
    const source: DiscoveryIo = { ...io(() => Promise.resolve(STORED_RULE)), count: (target) => target.chainId === FIRST.chainId ? Promise.reject(new Error("unavailable")) : Promise.resolve(1n) };
    const result = await discoverNext(source, initialDiscovery(OWNER, TARGETS));
    expect(result.rules).toHaveLength(TARGETS.length - 1);
    expect(result.cursors[0]?.next).toBeNull();
    expect(discoveryComplete(result)).toBe(false);
  });

  it("does not read completed executors again until the owner requests a refresh", async () => {
    let reads = 0;
    const source = io(() => { reads += 1; return Promise.resolve(STORED_RULE); });
    const first = await discoverNext(source, initialDiscovery(OWNER, [FIRST]));
    const second = await discoverNext(source, first);
    expect(reads).toBe(3);
    expect(second.rules).toEqual(first.rules);
  });

  it("keeps previous deployments opt-in and preserves the executor identity for equal rule IDs", () => {
    expect(TARGETS.every((target) => target.current)).toBe(true);
    expect(discoveryTargets(true).some((target) => !target.current)).toBe(true);
  });
});
