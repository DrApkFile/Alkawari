import { describe, expect, it } from "vitest";
import { isAddressEqual, type Address, type Log } from "viem";
import { encodeCreateRule, TESTNET_REGISTRY, verifyPlan, type ChainRule } from "@alkawari/core";
import { storeAsExecutor } from "../../packages/core/test/chainStore.ts";
import type { ReadBackIo } from "../src/lib/readback.ts";
import { NOT_READABLE_YET, READ_RETRIES, READ_RETRY_MS, readChainRuleOnce, readReceiptOnce, withRetries } from "../src/lib/receiptRead.ts";
import type { SignedRecord } from "../src/lib/signedRules.ts";
import { makeLog } from "./logs.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const BOOK = [{ label: "savings", address: SAVINGS }];
const NOW = 1_795_830_000n;
const HASH = `0x${"cd".repeat(32)}` as const;
const UNICHAIN = 1301;
const BASE = 84532;
const UNI_EXECUTOR: Address = "0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a";
const BASE_EXECUTOR: Address = "0x697ee576c5909c06Cf2326924d31a8b0a2273750";

function unichainRule() {
  const raw = {
    kind: "plan",
    trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
    action: { type: "send_fixed", network: "unichain", token: "USDC", amount: "1", recipient: "book:savings" },
    limits: { perRun: "1", perDay: "2", expiresInDays: null, maxRuns: null },
  };
  const result = verifyPlan(raw, { userText: "pay savings", connectedAddress: OWNER, addressBook: BOOK, environment: "testnet", now: NOW, registry: TESTNET_REGISTRY });
  if (!result.ok) throw new Error(result.reason);
  const record: SignedRecord = {
    chainId: UNICHAIN,
    ruleId: "2",
    summary: result.summary,
    createRuleData: encodeCreateRule(result.plan).data,
    notes: { limitsSource: result.plan.limitsSource, approvalDays: result.plan.approval.days.toString() },
    createTxHash: HASH,
    createdBlock: "100",
  };
  return { record, stored: storeAsExecutor(result.plan, result.plan.owner) };
}

const { record, stored } = unichainRule();
const EMPTY: ChainRule = { ...stored.rule, owner: "0x0000000000000000000000000000000000000000" };
const uniLog = makeLog(UNI_EXECUTOR, "RuleCreated", { ruleId: 2n, ...stored.created, topic1: 0n, topic2: 0n, firstRunAt: 0n }, 100n);

interface Call { readonly chainId: number; readonly executor: Address | null }

function chainsIo(lagReads: number, baseRule: ChainRule = EMPTY): { readonly io: ReadBackIo; readonly calls: Call[] } {
  const calls: Call[] = [];
  let reads = 0;
  const io: ReadBackIo = {
    getRule: (chainId, executor) => {
      calls.push({ chainId, executor });
      reads += 1;
      if (chainId === BASE && isAddressEqual(executor, BASE_EXECUTOR)) return Promise.resolve(baseRule);
      if (chainId === UNICHAIN && isAddressEqual(executor, UNI_EXECUTOR)) return Promise.resolve(reads <= lagReads ? EMPTY : stored.rule);
      return Promise.reject(new Error("no such executor"));
    },
    getRuleView: () => Promise.reject(new Error("deployment 2 has no full getRule")),
    txLogs: (chainId): Promise<readonly Log[]> => {
      calls.push({ chainId, executor: null });
      return Promise.resolve(chainId === UNICHAIN ? [uniLog] : []);
    },
    latestTimestamp: () => Promise.resolve(NOW),
  };
  return { io, calls };
}

function fakeClock() {
  const waits: number[] = [];
  const retries: number[] = [];
  return { waits, retries, deps: { sleep: (ms: number) => { waits.push(ms); return Promise.resolve(); }, onRetry: (retry: number) => { retries.push(retry); } } };
}

describe("A01 receipt read state right after creation (RPC lag)", () => {
  it("A01 a rule the RPC does not show yet reads as not-yet, then ✓ after an automatic retry", async () => {
    const { io } = chainsIo(2);
    const clock = fakeClock();
    const result = await withRetries(() => readReceiptOnce(io, record, BOOK, TESTNET_REGISTRY), clock.deps);
    expect(result).toEqual({ kind: "match", rendered: record.summary });
    expect(clock.retries).toEqual([1, 2]);
    expect(clock.waits).toEqual([READ_RETRY_MS, READ_RETRY_MS]);
  });

  it("A01 after 3 retries 5 s apart it stops at 'Not readable yet', never ✗", async () => {
    const { io } = chainsIo(Number.MAX_SAFE_INTEGER);
    const clock = fakeClock();
    const result = await withRetries(() => readReceiptOnce(io, record, BOOK, TESTNET_REGISTRY), clock.deps);
    expect(result.kind).toBe("not_yet");
    expect(clock.waits).toEqual(Array.from({ length: READ_RETRIES }, () => READ_RETRY_MS));
    expect(NOT_READABLE_YET).toBe("Not readable yet — read again");
  });

  it("A01 an RPC error is not-yet as well, and a real mismatch is still reported as one", async () => {
    const failing: ReadBackIo = { getRule: () => Promise.reject(new Error("rpc down")), getRuleView: () => Promise.reject(new Error("rpc down")), txLogs: () => Promise.resolve([uniLog]), latestTimestamp: () => Promise.resolve(NOW) };
    expect((await readReceiptOnce(failing, record, BOOK, TESTNET_REGISTRY)).kind).toBe("not_yet");
    const { io } = chainsIo(0);
    const tampered: ReadBackIo = { ...io, getRule: () => Promise.resolve({ ...stored.rule, perRun: 2_000_000n, amount: 2_000_000n }) };
    expect((await readReceiptOnce(tampered, record, BOOK, TESTNET_REGISTRY)).kind).toBe("mismatch");
  });
});

describe("A01 every read uses the rule's own chain and executor (wrong-chain regression)", () => {
  it("A01 a Unichain rule 2 is read on Unichain from the Unichain executor, while Base has no rule 2", async () => {
    const { io, calls } = chainsIo(0, EMPTY);
    expect((await readReceiptOnce(io, record, BOOK, TESTNET_REGISTRY)).kind).toBe("match");
    expect(calls.length).toBeGreaterThan(0);
    for (const call of calls) {
      expect(call.chainId).toBe(UNICHAIN);
      if (call.executor !== null) expect(isAddressEqual(call.executor, UNI_EXECUTOR)).toBe(true);
    }
  });

  it("A01 a Unichain rule 2 still matches when Base holds a different rule 2", async () => {
    const otherBaseRule: ChainRule = { ...stored.rule, owner: "0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b", amount: 9_000_000n };
    const { io, calls } = chainsIo(0, otherBaseRule);
    expect((await readReceiptOnce(io, record, BOOK, TESTNET_REGISTRY)).kind).toBe("match");
    expect(calls.every((call) => call.chainId === UNICHAIN)).toBe(true);
  });

  it("A01 the chain-rule panel for a browser with no signed record also reads Unichain and shows 1 USDC", async () => {
    const { io, calls } = chainsIo(0);
    const read = await readChainRuleOnce(io, 2, UNICHAIN, 2n, HASH, TESTNET_REGISTRY);
    if (read.kind !== "ready") throw new Error(read.kind);
    expect(read.facts.find((fact) => fact.label === "Per-run cap")).toEqual({ label: "Per-run cap", value: "1 USDC", raw: "1000000 base units" });
    expect(read.facts.find((fact) => fact.label === "Action")?.value).toContain("send 1 USDC on Unichain Sepolia");
    expect(calls.every((call) => call.chainId === UNICHAIN)).toBe(true);
  });
});
