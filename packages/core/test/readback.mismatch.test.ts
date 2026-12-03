import { getAddress } from "viem";
import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import { compareReadBack, summarySha256 } from "../src/readback/compare.ts";
import { decodeChainRule } from "../src/readback/decode.ts";
import { ZERO_ADDRESS } from "../src/solidity.ts";
import type { VerifyAccepted } from "../src/types.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { notesOf, storeAsExecutor, type StoredRule } from "./chainStore.ts";
import { STRANGER, context, fixedPlan, percentPlan } from "./helpers.ts";

const BOOK = context().addressBook;

function accepted(raw: unknown): VerifyAccepted {
  const result = verifyPlan(raw, context());
  if (!result.ok) throw new Error(`fixture plan refused: ${result.reason}`);
  return result;
}

function readBack(result: VerifyAccepted, stored: StoredRule) {
  return decodeChainRule(
    { chainId: result.plan.actionChainId, rule: stored.rule, created: stored.created, addressBook: BOOK, registry: TESTNET_REGISTRY, executor: result.plan.executor },
    notesOf(result.plan),
  );
}

function compare(result: VerifyAccepted, stored: StoredRule) {
  const decoded = readBack(result, stored);
  if (!decoded.ok) throw new Error(`read-back refused: ${decoded.problem}`);
  return compareReadBack(
    { summary: result.summary, actionChainId: result.plan.actionChainId, ruleInput: result.plan.ruleInput },
    decoded.plan,
    TESTNET_REGISTRY,
  );
}

describe("R02 a planted mismatch shows ✗ with the differing fields", () => {
  const signed = accepted(fixedPlan());
  const honest = storeAsExecutor(signed.plan, signed.plan.owner);

  it("R02 an untouched rule matches", () => {
    expect(compare(signed, honest).matches).toBe(true);
  });

  it("R02 a per-day cap that differs on chain fails and names perDay, with the changed summary line", () => {
    const planted = { ...honest, rule: { ...honest.rule, perDay: honest.rule.perDay + 1_000_000n } };
    const result = compare(signed, planted);
    expect(result.matches).toBe(false);
    expect(result.textMatches).toBe(false);
    expect(result.fieldChanges).toEqual([{ field: "perDay", label: "Most per UTC day", before: "200 USDC", after: "201 USDC" }]);
    expect(result.lineChanges.map((change) => change.line)).toEqual([3, 5]);
  });

  it("R02 a different recipient on chain fails and names recipient", () => {
    const planted = { ...honest, rule: { ...honest.rule, recipient: STRANGER } };
    const result = compare(signed, planted);
    expect(result.matches).toBe(false);
    expect(result.fieldChanges.map((change) => change.field)).toEqual(["recipient"]);
  });

  it("R02 a minimum payment that exists only in the RuleCreated log is compared too", () => {
    const percent = accepted(percentPlan());
    const stored = storeAsExecutor(percent.plan, percent.plan.owner);
    const planted = { ...stored, created: { ...stored.created, minAmount: 7_000_000n } };
    const result = compare(percent, planted);
    expect(result.matches).toBe(false);
    expect(result.fieldChanges).toEqual([{ field: "minAmount", label: "Smallest payment that counts", before: "any amount", after: "7 USDC" }]);
  });

  it("R02 the SHA-256 of the summary is the UTF-8 digest, stable for the same text", () => {
    expect(summarySha256("abc")).toBe("0xba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    expect(summarySha256(signed.summary)).toBe(summarySha256(signed.summary.split("\n").join("\n")));
    expect(summarySha256(signed.summary)).not.toBe(summarySha256(`${signed.summary} `));
  });
});

describe("R03 the decoder refuses a read-back it cannot tie to the executor's storage", () => {
  const signed = accepted(percentPlan());
  const honest = storeAsExecutor(signed.plan, signed.plan.owner);

  it.each([
    ["RULE_NOT_FOUND", "owner", { ...honest, rule: { ...honest.rule, owner: ZERO_ADDRESS } }],
    ["LOG_MISMATCH", "owner", { ...honest, created: { ...honest.created, owner: STRANGER } }],
    ["LOG_MISMATCH", "expiresAt", { ...honest, created: { ...honest.created, expiresAt: honest.created.expiresAt + 1n } }],
    ["LOG_MISMATCH", "subscriptionKey", { ...honest, created: { ...honest.created, triggerChainId: 1301n } }],
    ["KIND_UNKNOWN", "actionKind", { ...honest, rule: { ...honest.rule, actionKind: 9 } }],
    ["TOKEN_UNKNOWN", "actionToken", { ...honest, rule: { ...honest.rule, actionToken: getAddress(STRANGER) } }],
  ] as const)("R03 %s on %s", (code, field, stored) => {
    expect(readBack(signed, stored)).toEqual({ ok: false, problem: code, field });
  });
});
