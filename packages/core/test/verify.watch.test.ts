import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { ActionKind, TriggerKind } from "../src/onchain.ts";
import { TESTNET_REGISTRY } from "../src/registry.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyAccepted } from "../src/types.ts";
import {
  BASE_USDC,
  DEMO_NFT,
  OWNER,
  STRANGER,
  V2_REGISTRY,
  V3_BASE_EXECUTOR,
  approvalPlan,
  fixedPlan,
  nftPlan,
  percentPlan,
  watchContext,
} from "./helpers.ts";

function accepted(raw: unknown, ctx = watchContext()): VerifyAccepted {
  const result = verifyPlan(raw, ctx);
  if (!result.ok) throw new Error(`refused: ${result.reason} on ${result.field}`);
  return result;
}

describe("W core: NFT and approval watch triggers verify only as same-chain alerts", () => {
  it("W-core an NFT alert with the contract typed in the text becomes kind 3, notify, no money fields", () => {
    const { plan } = accepted(nftPlan());
    expect(plan.ruleInput).toMatchObject({
      triggerKind: TriggerKind.NFT_SENT,
      triggerChainId: 84532n,
      triggerToken: DEMO_NFT,
      actionKind: ActionKind.NOTIFY,
      perRun: 0n,
      perDay: 0n,
      amount: 0n,
      percentBps: 0,
    });
    expect(plan.executor).toBe(V3_BASE_EXECUTOR);
    expect(plan.contractSource).toEqual({ kind: "user_text" });
  });

  it("W-core an NFT contract from the address book is accepted and named by its label", () => {
    const ctx = watchContext({ userText: "alert me when my apes leave", addressBook: [{ label: "apes", address: DEMO_NFT }] });
    const { plan } = accepted(nftPlan({ trigger: { contract: "book:apes" } }), ctx);
    expect(plan.contractSource).toEqual({ kind: "address_book", label: "apes" });
  });

  it("W-core an approval alert keeps its threshold in base units and watches USDC on the same chain", () => {
    const { plan } = accepted(approvalPlan());
    expect(plan.ruleInput).toMatchObject({ triggerKind: TriggerKind.APPROVAL_GIVEN, triggerToken: BASE_USDC, minAmount: 2_000_000n });
  });

  it.each([
    ["send_fixed", { ...fixedPlan(), trigger: { type: "approval_given", network: "base", token: "USDC", minAmount: null } }],
    ["send_percent", { ...percentPlan(), trigger: { type: "nft_sent", network: "base", contract: DEMO_NFT } }],
  ])("W-core a %s action on a watch trigger is ALERT_ONLY_TRIGGER", (_name, raw) => {
    expect(verifyPlan(raw, watchContext())).toMatchObject({ ok: false, reason: "ALERT_ONLY_TRIGGER" });
  });

  it("W-core property: a watch trigger only ever verifies with notify", () => {
    const action = fc.oneof(
      fc.record({ type: fc.constant("send_fixed"), network: fc.constantFrom("base", "unichain"), token: fc.constant("USDC"), amount: fc.constantFrom("1", "5"), recipient: fc.constantFrom("self", STRANGER) }),
      fc.record({ type: fc.constant("send_percent"), network: fc.constantFrom("base", "unichain"), token: fc.constant("USDC"), percentBps: fc.integer({ min: 1, max: 10_000 }), recipient: fc.constant("self") }),
      fc.record({ type: fc.constant("notify"), network: fc.constantFrom("base", "unichain"), label: fc.constant("x") }),
    );
    const trigger = fc.oneof(
      fc.record({ type: fc.constant("nft_sent"), network: fc.constantFrom("base", "unichain"), contract: fc.constantFrom(DEMO_NFT, STRANGER) }),
      fc.record({ type: fc.constant("approval_given"), network: fc.constantFrom("base", "unichain"), token: fc.constant("USDC"), minAmount: fc.constantFrom(null, "2") }),
    );
    fc.assert(
      fc.property(trigger, action, (t, a) => {
        const raw = { kind: "plan", trigger: t, action: a, limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null } };
        const result = verifyPlan(raw, watchContext());
        if (!result.ok) return;
        expect(result.plan.ruleInput.actionKind).toBe(ActionKind.NOTIFY);
        expect(result.plan.ruleInput.triggerChainId).toBe(BigInt(result.plan.actionChainId));
        if (result.plan.ruleInput.triggerKind === TriggerKind.NFT_SENT) expect(watchContext().userText).toContain(result.plan.ruleInput.triggerToken);
      }),
      { numRuns: 500, seed: 7 },
    );
  });

  it("W-core an NFT on Base with the alert on Unichain is WATCH_CROSS_CHAIN", () => {
    expect(verifyPlan(nftPlan({ action: { network: "unichain" } }), watchContext())).toMatchObject({ ok: false, reason: "WATCH_CROSS_CHAIN" });
  });

  it.each([
    ["not in the text", STRANGER, "CONTRACT_NOT_FROM_USER"],
    ["only a prefix of a longer hex string in the text", DEMO_NFT.slice(0, 41), "CONTRACT_INVALID"],
    ["an unknown address-book label", "book:apes", "CONTRACT_NOT_FROM_USER"],
    ["the user's own wallet", "self", "CONTRACT_INVALID"],
  ])("W-core an NFT contract %s is refused", (_name, contract, reason) => {
    expect(verifyPlan(nftPlan({ trigger: { contract } }), watchContext())).toMatchObject({ ok: false, reason, field: "trigger.contract" });
  });

  it.each([
    ["USDC", BASE_USDC],
    ["the executor", V3_BASE_EXECUTOR],
    ["the owner", OWNER],
  ])("W-core an NFT contract that is %s, even when typed, is CONTRACT_INVALID", (_name, address) => {
    const ctx = watchContext({ userText: `alert me when an NFT from ${address} leaves` });
    expect(verifyPlan(nftPlan({ trigger: { contract: address } }), ctx)).toMatchObject({ ok: false, reason: "CONTRACT_INVALID" });
  });

  it("W-core money limits on a watch rule are LIMIT_INVALID", () => {
    expect(verifyPlan(approvalPlan({ limits: { perDay: "10" } }), watchContext())).toMatchObject({ ok: false, reason: "LIMIT_INVALID" });
  });

  it("W-core an approval of a token not on the list, or a zero threshold, is refused", () => {
    expect(verifyPlan(approvalPlan({ trigger: { token: "WETH" } }), watchContext())).toMatchObject({ ok: false, reason: "TOKEN_UNKNOWN" });
    expect(verifyPlan(approvalPlan({ trigger: { minAmount: "0" } }), watchContext())).toMatchObject({ ok: false, reason: "AMOUNT_INVALID" });
  });

  it("W-core on the deployment 2 registry an otherwise valid watch plan is WATCH_NOT_DEPLOYED", () => {
    expect(V2_REGISTRY.abi).toBe("v2");
    expect(verifyPlan(nftPlan(), watchContext({ registry: V2_REGISTRY }))).toMatchObject({ ok: false, reason: "WATCH_NOT_DEPLOYED" });
  });

  it("W-core the committed addresses.json is deployment 3, so a watch plan verifies on it", () => {
    expect(TESTNET_REGISTRY.abi).toBe("v3");
    expect(verifyPlan(nftPlan(), watchContext({ registry: TESTNET_REGISTRY }))).toMatchObject({ ok: true });
  });
});
