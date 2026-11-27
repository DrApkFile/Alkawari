import { describe, expect, it } from "vitest";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyResult } from "../src/types.ts";
import {
  BASE_EXECUTOR, BASE_USDC, FRIEND, OWNER, SAVINGS, STRANGER, UNICHAIN_EXECUTOR, UNICHAIN_USDC,
  context, fixedPlan, percentPlan,
} from "./helpers.ts";

function accepted(result: VerifyResult) {
  if (!result.ok) throw new Error(`expected acceptance, got ${result.reason} at ${result.field}`);
  return result;
}

function flipFirstLetterCase(address: string): string {
  const index = address.slice(2).search(/[a-fA-F]/) + 2;
  const letter = address.charAt(index);
  const flipped = letter === letter.toLowerCase() ? letter.toUpperCase() : letter.toLowerCase();
  return `${address.slice(0, index)}${flipped}${address.slice(index + 1)}`;
}

describe("verifier networks and tokens come from addresses.json, never from model text", () => {
  it.each(["ethereum", "base-mainnet", "84532", ""])("refuses action network %j with CHAIN_UNSUPPORTED", (network) => {
    expect(verifyPlan(fixedPlan({ action: { network } }), context())).toMatchObject({ reason: "CHAIN_UNSUPPORTED" });
  });

  it("refuses an unknown trigger network with CHAIN_UNSUPPORTED", () => {
    expect(verifyPlan(fixedPlan({ trigger: { network: "arbitrum" } }), context())).toMatchObject({
      reason: "CHAIN_UNSUPPORTED",
      field: "trigger.network",
    });
  });

  it("refuses a mainnet context because no mainnet executor is deployed", () => {
    expect(verifyPlan(fixedPlan(), context({ environment: "mainnet" }))).toMatchObject({ reason: "CHAIN_UNSUPPORTED" });
  });

  it("refuses a Unichain trigger for a Base action because the Base executor has no such pairing", () => {
    const plan = fixedPlan({ trigger: { network: "unichain" }, action: { network: "base" } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "TOKEN_NOT_ALLOWED", field: "trigger.token" });
  });

  it.each([
    ["a made-up token address", "0x1234567890123456789012345678901234567890"],
    ["the real USDC address written by the model", BASE_USDC],
    ["another symbol", "DAI"],
    ["a lowercase symbol", "usdc"],
  ])("refuses %s as the action token with TOKEN_UNKNOWN", (_label, token) => {
    expect(verifyPlan(fixedPlan({ action: { token } }), context())).toMatchObject({ reason: "TOKEN_UNKNOWN" });
  });

  it("refuses a made-up trigger token address with TOKEN_UNKNOWN", () => {
    const plan = fixedPlan({ trigger: { token: "0x9999999999999999999999999999999999999999" } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "TOKEN_UNKNOWN", field: "trigger.token" });
  });

  it("uses the pinned USDC and executor of each chain for a cross-chain Base → Unichain rule", () => {
    const { plan } = accepted(verifyPlan(percentPlan(), context()));
    expect(plan.ruleInput).toMatchObject({ triggerChainId: 84532n, triggerToken: BASE_USDC, actionToken: UNICHAIN_USDC });
    expect(plan.executor).toBe(UNICHAIN_EXECUTOR);
    expect(plan.actionChainId).toBe(1301);
  });
});

describe("verifier recipients: the model never supplies an address", () => {
  it("refuses an address that is not in the user's text", () => {
    const plan = fixedPlan({ action: { recipient: STRANGER } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "RECIPIENT_NOT_FROM_USER" });
  });

  it("refuses an address that only appears as part of a longer hex string in the user's text", () => {
    const hash = `${STRANGER}${"ab".repeat(12)}`;
    const plan = fixedPlan({ action: { recipient: STRANGER } });
    expect(verifyPlan(plan, context({ userText: `see tx ${hash}` }))).toMatchObject({ reason: "RECIPIENT_NOT_FROM_USER" });
  });

  it("accepts the user's address typed in lowercase and returns it checksummed", () => {
    const lower = SAVINGS.toLowerCase();
    const { plan } = accepted(verifyPlan(fixedPlan({ action: { recipient: lower } }), context({ userText: `pay ${lower}` })));
    expect(plan.ruleInput.recipient).toBe(SAVINGS);
  });

  it("refuses a mixed-case address with a wrong checksum with RECIPIENT_INVALID", () => {
    const broken = flipFirstLetterCase(SAVINGS);
    expect(broken.toLowerCase()).toBe(SAVINGS.toLowerCase());
    expect(broken).not.toBe(SAVINGS);
    const result = verifyPlan(fixedPlan({ action: { recipient: broken } }), context({ userText: `pay ${broken}` }));
    expect(result).toMatchObject({ reason: "RECIPIENT_INVALID" });
  });

  it.each([
    ["the zero address", "0x0000000000000000000000000000000000000000"],
    ["the Base executor", BASE_EXECUTOR],
    ["the Base USDC token", BASE_USDC],
    ["the Unichain executor", UNICHAIN_EXECUTOR],
  ])("refuses %s as recipient even when the user typed it", (_label, address) => {
    const result = verifyPlan(fixedPlan({ action: { recipient: address } }), context({ userText: `send to ${address}` }));
    expect(result).toMatchObject({ reason: "RECIPIENT_INVALID" });
  });

  it("resolves an address-book label to the book's address", () => {
    const { plan } = accepted(verifyPlan(fixedPlan({ action: { recipient: "book:Friend" } }), context()));
    expect(plan.ruleInput.recipient).toBe(FRIEND);
    expect(plan.recipientSource).toEqual({ kind: "address_book", label: "friend" });
  });

  it("refuses a label that is missing from the address book or appears twice", () => {
    const twice = context({ addressBook: [{ label: "friend", address: FRIEND }, { label: "FRIEND", address: SAVINGS }] });
    expect(verifyPlan(fixedPlan({ action: { recipient: "book:landlord" } }), context())).toMatchObject({
      reason: "RECIPIENT_NOT_FROM_USER",
    });
    expect(verifyPlan(fixedPlan({ action: { recipient: "book:friend" } }), twice)).toMatchObject({
      reason: "RECIPIENT_NOT_FROM_USER",
    });
  });

  it("resolves self to the connected wallet", () => {
    const plan = percentPlan({ action: { recipient: "self" } });
    expect(accepted(verifyPlan(plan, context())).plan.ruleInput.recipient).toBe(OWNER);
  });

  it("refuses self on the same chain and token as the trigger with LOOP_RISK", () => {
    const plan = fixedPlan({ action: { recipient: "self" } });
    expect(verifyPlan(plan, context())).toMatchObject({ reason: "LOOP_RISK" });
  });

  it("refuses an invalid connected wallet with CONTEXT_INVALID", () => {
    expect(verifyPlan(fixedPlan(), context({ connectedAddress: "0x123" }))).toMatchObject({ reason: "CONTEXT_INVALID" });
  });
});
