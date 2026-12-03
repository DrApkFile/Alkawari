import { describe, expect, it } from "vitest";
import { encodeCreateRule, TESTNET_REGISTRY, verifyPlan, type VerifyAccepted } from "@alkawari/core";
import { storeAsExecutor, type StoredRule } from "../../packages/core/test/chainStore.ts";
import type { KeyValueStore } from "../src/lib/addressBook.ts";
import { readRuleBack, type ReadBackIo } from "../src/lib/readback.ts";
import { checkReceipt } from "../src/lib/receiptCheck.ts";
import { findSigned, rememberSigned, SIGNED_RULES_KEY, type SignedRecord } from "../src/lib/signedRules.ts";
import { EXECUTOR, makeLog } from "./logs.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const BOOK = [{ label: "savings", address: SAVINGS }];
const NOW = 1_795_830_000n;
const HASH = `0x${"cd".repeat(32)}` as const;
const V2_BASE = { chainId: 84532, executor: EXECUTOR, abi: "v2" } as const;

function verified(): VerifyAccepted {
  const raw = {
    kind: "plan",
    trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
    action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient: "book:savings" },
    limits: { perRun: "1", perDay: "2", expiresInDays: null, maxRuns: null },
  };
  const result = verifyPlan(raw, { userText: "pay savings", connectedAddress: OWNER, addressBook: BOOK, environment: "testnet", now: NOW, registry: TESTNET_REGISTRY });
  if (!result.ok) throw new Error(result.reason);
  return result;
}

function recordOf(result: VerifyAccepted): SignedRecord {
  return {
    chainId: result.plan.actionChainId,
    ruleId: "7",
    summary: result.summary,
    createRuleData: encodeCreateRule(result.plan).data,
    notes: { limitsSource: result.plan.limitsSource, approvalDays: result.plan.approval.days.toString() },
    createTxHash: HASH,
    createdBlock: "100",
  };
}

const chainOf = (stored: StoredRule) => ({ ...stored, chainNow: NOW, executor: EXECUTOR });

describe("A01 receipt check after createRule confirms", () => {
  const result = verified();
  const stored = storeAsExecutor(result.plan, result.plan.owner);

  it("A01 shows ✓ when the rule read back renders to the signed summary", () => {
    expect(checkReceipt(recordOf(result), chainOf(stored), BOOK, TESTNET_REGISTRY)).toEqual({ kind: "match", rendered: result.summary });
  });

  it("A01 shows ✗ with the differing field when the chain holds another per-run cap", () => {
    const planted = { ...stored, rule: { ...stored.rule, perRun: 2_000_000n, amount: 2_000_000n } };
    const check = checkReceipt(recordOf(result), chainOf(planted), BOOK, TESTNET_REGISTRY);
    if (check.kind !== "mismatch") throw new Error(check.kind);
    expect(check.fieldChanges.map((change) => [change.field, change.before, change.after])).toEqual([
      ["amount", "1 USDC", "2 USDC"],
      ["perRun", "1 USDC", "2 USDC"],
    ]);
    expect(check.onlyLocalText).toBe(false);
  });

  it("A01 a renamed address-book entry shows ✗ but says every on-chain value matches", () => {
    const check = checkReceipt(recordOf(result), chainOf(stored), [{ label: "pot", address: SAVINGS }], TESTNET_REGISTRY);
    expect(check).toMatchObject({ kind: "mismatch", fieldChanges: [], onlyLocalText: true });
  });

  it("A01 says it could not compare when the RuleCreated event disagrees with storage", () => {
    const planted = { ...stored, created: { ...stored.created, expiresAt: stored.created.expiresAt + 1n } };
    expect(checkReceipt(recordOf(result), chainOf(planted), BOOK, TESTNET_REGISTRY)).toEqual({
      kind: "unreadable",
      message: "The RuleCreated event does not agree with the executor's stored rule. (field expiresAt)",
    });
  });
});

describe("A02 reading the rule back", () => {
  const result = verified();
  const stored = storeAsExecutor(result.plan, result.plan.owner);
  const createdLog = makeLog(EXECUTOR, "RuleCreated", { ruleId: 7n, ...stored.created, topic1: 0n, topic2: 0n, firstRunAt: 0n }, 100n);
  const io = (logs = [createdLog], fail = false): ReadBackIo => ({
    getRule: () => (fail ? Promise.reject(new Error("rpc down")) : Promise.resolve(stored.rule)),
    txLogs: () => Promise.resolve(logs),
    getRuleView: () => Promise.reject(new Error("deployment 2 has no full getRule")),
    latestTimestamp: () => Promise.resolve(NOW),
  });

  it("A02 pairs getRule with the RuleCreated event of the creation transaction", async () => {
    expect(await readRuleBack(io(), V2_BASE, 7n, HASH)).toEqual({ ok: true, value: { rule: stored.rule, created: stored.created, chainNow: NOW, executor: EXECUTOR } });
  });

  it("A02 a failed read says nothing changed and offers no guessed value", async () => {
    expect(await readRuleBack(io([createdLog], true), V2_BASE, 7n, HASH)).toEqual({ ok: false, transient: true, message: "Could not read the rule back from the chain yet. Nothing changed; try again." });
  });

  it("A02 a creation transaction without this rule's RuleCreated event is reported, not skipped", async () => {
    expect((await readRuleBack(io([]), V2_BASE, 7n, HASH)).ok).toBe(false);
    expect((await readRuleBack(io(), V2_BASE, 8n, HASH)).ok).toBe(false);
  });
});

describe("A03 signed summaries kept in this browser", () => {
  const memory = (initial: string | null = null): KeyValueStore & { value: string | null } => ({
    value: initial,
    getItem(key) { return key === SIGNED_RULES_KEY ? this.value : null; },
    setItem(_key, value) { this.value = value; },
  });

  it("A03 finds the record saved for a chain and rule", () => {
    const store = memory();
    const record = recordOf(verified());
    expect(rememberSigned(store, record)).toBe(true);
    expect(findSigned(store, 2, 84532, 7n)).toEqual(record);
    expect(findSigned(store, 2, 84532, 8n)).toBeNull();
  });

  it("A03 an unreadable store is reported and is not overwritten", () => {
    const store = memory("{broken");
    expect(findSigned(store, 2, 84532, 7n)).toBe("unreadable");
    expect(rememberSigned(store, recordOf(verified()))).toBe(false);
    expect(store.value).toBe("{broken");
  });
});
