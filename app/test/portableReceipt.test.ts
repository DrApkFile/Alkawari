import { describe, expect, it } from "vitest";
import { encodeCreateRule, TESTNET_REGISTRY, verifyPlan } from "@alkawari/core";
import { storeAsExecutor, viewOf } from "../../packages/core/test/chainStore.ts";
import { exportReceipt, importReceipt, MAX_RECEIPT_BYTES, verifyImportedReceipt } from "../src/lib/portableReceipt.ts";
import type { SignedRecord } from "../src/lib/signedRules.ts";
import type { ReadBackIo } from "../src/lib/readback.ts";
import { OWNER, KEY, makeLog } from "./logs.ts";

const NOW = 1_795_830_000n;
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const CHAIN = TESTNET_REGISTRY.chains[0];
if (CHAIN === undefined) throw new Error("No executor in the test registry");
const result = verifyPlan({
  kind: "plan", trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_fixed", network: "base", token: "USDC", amount: "1", recipient: "book:savings" },
  limits: { perRun: "1", perDay: "2", expiresInDays: null, maxRuns: null },
}, { userText: "pay savings", connectedAddress: OWNER, addressBook: [{ label: "savings", address: SAVINGS }], environment: "testnet", now: NOW, registry: TESTNET_REGISTRY });
if (!result.ok) throw new Error(result.reason);
const TARGET = { deployment: TESTNET_REGISTRY.deployment, chainId: CHAIN.chainId, ruleId: 7n };
const RECORD: SignedRecord = { deployment: TARGET.deployment, chainId: TARGET.chainId, ruleId: "7", summary: result.summary, createRuleData: encodeCreateRule(result.plan).data, notes: { limitsSource: result.plan.limitsSource, approvalDays: result.plan.approval.days.toString() }, createTxHash: KEY, createdBlock: "100" };
const STORED = storeAsExecutor(result.plan, OWNER);
const LOG = makeLog(CHAIN.executor, "RuleCreated", { ruleId: 7n, ...STORED.created, topic1: 0n, topic2: 0n, firstRunAt: 0n }, 100n);
const IO: ReadBackIo = { getRule: () => Promise.resolve(STORED.rule), getRuleView: () => Promise.resolve(viewOf(STORED, NOW)), latestTimestamp: () => Promise.resolve(NOW), txLogs: () => Promise.resolve([LOG]) };

describe("A-C05 portable receipt copies remain untrusted until checked against their own chain", () => {
  it("round trips a receipt without exporting the browser's other contacts or signing records", () => {
    expect(importReceipt(exportReceipt(RECORD), TARGET)).toEqual({ ok: true, record: RECORD });
    const exported: unknown = JSON.parse(exportReceipt(RECORD));
    expect(Object.keys(exported as object).sort()).toEqual(["format", "record", "summaryHash", "version"]);
  });

  it("rejects altered wording, other rule IDs, networks, deployments and oversized files", () => {
    const raw = exportReceipt(RECORD);
    expect(importReceipt(raw.replace("When you", "Whenever you"), TARGET).ok).toBe(false);
    for (const target of [{ ...TARGET, ruleId: 8n }, { ...TARGET, chainId: 1301 }, { ...TARGET, deployment: 2 }]) expect(importReceipt(raw, target).ok).toBe(false);
    expect(importReceipt(" ".repeat(MAX_RECEIPT_BYTES + 1), TARGET).ok).toBe(false);
    expect(importReceipt("not json", TARGET).ok).toBe(false);
  });

  it("requires the actual creation transaction to emit this rule's event", async () => {
    expect((await verifyImportedReceipt({ ...IO, txLogs: () => Promise.resolve([]) }, TARGET, RECORD, TESTNET_REGISTRY)).kind).toBe("unreadable");
    expect((await verifyImportedReceipt(IO, { ...TARGET, ruleId: 8n }, RECORD, TESTNET_REGISTRY)).kind).toBe("unreadable");
  });

  it("checks rule parameters even when imported contact names differ from the current browser", async () => {
    const check = await verifyImportedReceipt(IO, TARGET, RECORD, TESTNET_REGISTRY);
    expect(check).toMatchObject({ kind: "mismatch", fieldChanges: [], onlyLocalText: true });
  });

  it("never turns an RPC outage or missing creation receipt into a successful comparison", async () => {
    expect((await verifyImportedReceipt({ ...IO, txLogs: () => Promise.reject(new Error("offline")) }, TARGET, RECORD, TESTNET_REGISTRY)).kind).toBe("not_yet");
  });
});
