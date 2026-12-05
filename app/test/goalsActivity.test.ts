import { describe, expect, it, vi } from "vitest";
import { encodeAbiParameters, encodeEventTopics, type Address, type Log } from "viem";
import { GOALS_ABI } from "@alkawari/core/goals";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { readGoalActivity } from "../src/lib/goals/activity.ts";
import type { GoalsDeployment } from "../src/lib/goals/deployments.ts";
import { ENGINE_EVENTS_ABI } from "../src/lib/abi.ts";
import { GOAL_TEST_ENGINE, GOAL_TEST_EXECUTOR } from "../../packages/core/test/goals/fixture.ts";

const fake = vi.hoisted(() => ({ logs: new Map<string, readonly Log[]>(), queries: [] as { address: Address; fromBlock: bigint; toBlock: bigint }[] }));
vi.mock("../src/lib/clients.ts", () => ({ publicClient: () => ({ getBlockNumber: () => Promise.resolve(500n), getLogs: (query: { address: Address; fromBlock: bigint; toBlock: bigint }) => { fake.queries.push(query); return Promise.resolve(fake.logs.get(query.address) ?? []); } }) }));
const network = TESTNET_REGISTRY.chains[0];
if (network === undefined || network.tokens[0] === undefined) throw new Error("Missing test network");
const target: GoalsDeployment = { chainId: network.chainId, name: network.name, token: network.tokens[0].address, callbackProxy: network.callbackProxy, executor: GOAL_TEST_EXECUTOR, engine: GOAL_TEST_ENGINE, deployBlock: 1n, engineDeployBlock: 1n };
const HASH = `0x${"98".repeat(32)}` as const;
function log(address: Address, topics: readonly `0x${string}`[], data: `0x${string}`): Log {
  return { address, topics: [...topics] as Log["topics"], data, blockNumber: 490n, blockHash: HASH, logIndex: 0, transactionHash: HASH, transactionIndex: 0, removed: false };
}
describe("G11 goals activity reads bounded actual events without inventing registration", () => {
  it("decodes the goals shared-budget refusal by its own enum and respects provider page limits", async () => {
    fake.queries.length = 0;
    fake.logs.clear();
    fake.logs.set(target.executor, [log(target.executor, encodeEventTopics({ abi: GOALS_ABI, eventName: "GoalRunRefused", args: { planId: 7n, triggerKey: HASH } }) as `0x${string}`[], encodeAbiParameters([{ type: "uint8" }], [8]))]);
    const result = await readGoalActivity(target, 7n);
    expect(result.rows.map((item) => item.label)).toEqual(["Refused: WALLET_DAILY_CAP"]);
    expect(result.rows[0]?.registration).toBeNull();
    expect(fake.queries[0]).toMatchObject({ fromBlock: 301n, toBlock: 500n });
    expect(result.actionNext).toBe(300n);
  });
  it("does not read exhausted cursors again or turn missing events into a watching status", async () => {
    fake.queries.length = 0;
    const result = await readGoalActivity(target, 7n, { actionNext: null, engineNext: null });
    expect(fake.queries).toEqual([]);
    expect(result).toEqual({ rows: [], actionNext: null, engineNext: null });
  });
  it("rejects another emitter or executor even when event signatures and plan IDs match", async () => {
    fake.logs.clear();
    const topics = encodeEventTopics({ abi: ENGINE_EVENTS_ABI, eventName: "RuleRegistered", args: { chainId: BigInt(target.chainId), executor: target.executor, ruleId: 7n } }) as `0x${string}`[];
    const data = encodeAbiParameters([{ type: "uint256" }], [1n]);
    fake.logs.set(target.engine, [log(target.executor, topics, data)]);
    expect((await readGoalActivity(target, 7n)).rows).toEqual([]);
    fake.logs.set(target.engine, [log(target.engine, topics, data)]);
    expect((await readGoalActivity(target, 7n)).rows[0]?.registration).toBe("registered");
  });
});
