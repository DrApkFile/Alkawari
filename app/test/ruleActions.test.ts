import { describe, expect, it } from "vitest";
import { decodeFunctionData, parseAbi, type TransactionReceipt } from "viem";
import type { KeyValueStore } from "../src/lib/addressBook.ts";
import { actionConfirmed, allowedRuleActions, encodeRuleAction } from "../src/lib/ruleActions.ts";
import { pendingAction, storeAction, RULE_ACTIONS_KEY } from "../src/lib/ruleActionStore.ts";
import { OWNER, PROXY, EXECUTOR, KEY, makeLog } from "./logs.ts";
import { STORED_RULE } from "./ruleFixture.ts";

const TARGET = { chainId: 84532, executor: EXECUTOR, ruleId: 1n };
const ABI = parseAbi(["function pauseRule(uint256 ruleId_)", "function resumeRule(uint256 ruleId_)", "function cancelRule(uint256 ruleId_)"]);

function storage(): KeyValueStore {
  const entries = new Map<string, string>();
  return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => { entries.set(key, value); } };
}

describe("A-C02 owner-authorized lifecycle controls", () => {
  it("offers pause or resume and cancel to the owner only, and no resume for expired or exhausted promises", () => {
    expect(allowedRuleActions(STORED_RULE, OWNER, 1_000n)).toEqual(["pause", "cancel"]);
    expect(allowedRuleActions({ ...STORED_RULE, paused: true }, OWNER, 1_000n)).toEqual(["resume", "cancel"]);
    expect(allowedRuleActions(STORED_RULE, PROXY, 1_000n)).toEqual([]);
    expect(allowedRuleActions(STORED_RULE, null, 1_000n)).toEqual([]);
    expect(allowedRuleActions(STORED_RULE, OWNER, 2_000n)).toEqual(["cancel"]);
    expect(allowedRuleActions({ ...STORED_RULE, maxRuns: 1, runs: 1 }, OWNER, 1_000n)).toEqual(["cancel"]);
    expect(allowedRuleActions({ ...STORED_RULE, cancelled: true }, OWNER, 1_000n)).toEqual([]);
  });

  it.each([["pause", "pauseRule"], ["resume", "resumeRule"], ["cancel", "cancelRule"]] as const)("encodes %s for the exact executor, chain and rule", (action, name) => {
    const tx = encodeRuleAction(action, TARGET);
    expect(tx.to).toBe(EXECUTOR);
    expect(tx.chainId).toBe(84532);
    expect(decodeFunctionData({ abi: ABI, data: tx.data })).toEqual({ functionName: name, args: [1n] });
  });

  it("requires the requested lifecycle event from the exact rule and executor, rather than transaction success alone", () => {
    const receipt = { transactionHash: KEY, status: "success", logs: [makeLog(EXECUTOR, "RulePaused", { ruleId: 1n }, 100n)] } as unknown as TransactionReceipt;
    const tx = { state: "Confirmed", hash: KEY, blockNumber: 100n, receipt } as const;
    expect(actionConfirmed("pause", TARGET, tx)).toBe(true);
    expect(actionConfirmed("resume", TARGET, tx)).toBe(false);
    expect(actionConfirmed("pause", { ...TARGET, executor: PROXY }, tx)).toBe(false);
    expect(actionConfirmed("pause", { ...TARGET, ruleId: 2n }, tx)).toBe(false);
    expect(actionConfirmed("pause", TARGET, { state: "UNKNOWN", hash: KEY })).toBe(false);
  });
});

describe("A-C03 pending rule actions survive reload without being submitted twice", () => {
  it("retains a submitted hash across reads and keeps equal rule IDs on different executors separate", () => {
    const store = storage();
    const submitted = { action: "pause", hash: KEY, account: OWNER } as const;
    expect(storeAction(store, TARGET, submitted)).toBe(true);
    expect(pendingAction(store, TARGET)).toEqual({ kind: "found", submitted });
    expect(pendingAction(store, { ...TARGET, executor: PROXY })).toEqual({ kind: "empty" });
    expect(pendingAction(store, { ...TARGET, chainId: 1301 })).toEqual({ kind: "empty" });
    expect(storeAction(store, TARGET, null)).toBe(true);
    expect(pendingAction(store, TARGET)).toEqual({ kind: "empty" });
  });

  it("does not erase corrupt or unreadable pending records to pretend the wallet is clear", () => {
    const store = storage();
    store.setItem(RULE_ACTIONS_KEY, "not-json");
    expect(pendingAction(store, TARGET)).toEqual({ kind: "unavailable" });
    expect(storeAction(store, TARGET, { action: "cancel", hash: KEY, account: OWNER })).toBe(false);
    expect(store.getItem(RULE_ACTIONS_KEY)).toBe("not-json");
    expect(pendingAction(null, TARGET)).toEqual({ kind: "unavailable" });
  });
});
