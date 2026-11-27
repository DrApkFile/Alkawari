import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { decodeFunctionData } from "viem";
import { CREATE_RULE_ABI, encodeCreateRule } from "../src/encode/createRule.ts";
import { VERIFIER_CODES } from "../src/errors.ts";
import { TESTNET_LIMITS } from "../src/limits.ts";
import { ActionKind, TriggerKind } from "../src/onchain.ts";
import { TESTNET_REGISTRY, protectedAddresses } from "../src/registry.ts";
import { renderSummary } from "../src/render/summary.ts";
import { SECONDS_PER_DAY, UINT16_MAX, UINT256_MAX, UINT32_MAX, UINT64_MAX } from "../src/solidity.ts";
import type { VerifiedPlan } from "../src/types.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { FIXTURE_PATH, buildFixture, serializeFixture } from "../scripts/fixture/build.ts";
import { PROPERTY_NOW, PROPERTY_USER_TEXT, propertyContext, randomPlan } from "../scripts/fixture/arbitraries.ts";
import { FRIEND, OWNER } from "./helpers.ts";

const PROPERTY_RUNS = 5000;
const USDC_UNIT = 1_000_000n;
const ADDRESSES_IN_TEXT = new Set(
  Array.from(PROPERTY_USER_TEXT.matchAll(/0x[0-9a-fA-F]{40}/g), (match) => match[0].toLowerCase()),
);
const ALLOWED_RECIPIENTS = new Set([OWNER.toLowerCase(), FRIEND.toLowerCase(), ...ADDRESSES_IN_TEXT]);
const PROTECTED = protectedAddresses(TESTNET_REGISTRY);

function assertSafe(plan: VerifiedPlan): void {
  const input = plan.ruleInput;
  const maxPerDay = TESTNET_LIMITS.PRODUCT_MAX_PER_DAY * USDC_UNIT;
  expect(input.expiresAt).toBeGreaterThan(PROPERTY_NOW);
  expect(input.expiresAt).toBeLessThanOrEqual(UINT64_MAX);
  expect(BigInt(input.maxRuns)).toBeLessThanOrEqual(UINT32_MAX);
  expect(input.minAmount).toBeLessThanOrEqual(UINT256_MAX);
  if (input.actionKind === ActionKind.NOTIFY) {
    expect([input.perRun, input.perDay, input.amount, BigInt(input.percentBps)]).toEqual([0n, 0n, 0n, 0n]);
  } else {
    expect(ALLOWED_RECIPIENTS.has(input.recipient.toLowerCase())).toBe(true);
    expect(PROTECTED.has(input.recipient.toLowerCase())).toBe(false);
    expect(input.perRun).toBeGreaterThan(0n);
    expect(input.perRun).toBeLessThanOrEqual(input.perDay);
    expect(input.perDay).toBeLessThanOrEqual(maxPerDay);
    expect(input.amount).toBeLessThanOrEqual(input.perRun);
    expect(BigInt(input.percentBps)).toBeLessThanOrEqual(UINT16_MAX);
  }
  if (input.actionKind === ActionKind.SEND_PERCENT) expect(input.percentBps).toBeGreaterThanOrEqual(1);
  if (input.triggerKind === TriggerKind.SCHEDULE) {
    expect(input.everySeconds).toBeGreaterThanOrEqual(TESTNET_LIMITS.MIN_SCHEDULE_SECONDS);
    expect(input.expiresAt - PROPERTY_NOW).toBeLessThanOrEqual(TESTNET_LIMITS.MAX_SCHEDULE_EXPIRY_DAYS * SECONDS_PER_DAY);
    expect(PROPERTY_NOW + input.everySeconds).toBeLessThan(input.expiresAt);
  } else {
    const loops = input.triggerChainId === BigInt(plan.actionChainId) && input.triggerToken === input.actionToken
      && input.recipient === plan.owner && input.actionKind !== ActionKind.NOTIFY;
    expect(loops).toBe(false);
  }
}

describe("property: every plan the verifier accepts is safe and encodable", () => {
  it("never accepts a plan that sends to an unknown address, exceeds a cap, loops or overflows a Solidity type", () => {
    fc.assert(
      fc.property(randomPlan, (raw) => {
        const result = verifyPlan(raw, propertyContext());
        if (!result.ok) return;
        assertSafe(result.plan);
        expect(renderSummary(result.plan)).toBe(result.summary);
        const decoded = decodeFunctionData({ abi: CREATE_RULE_ABI, data: encodeCreateRule(result.plan).data });
        expect(decoded.args[0]).toEqual(result.plan.ruleInput);
      }),
      { numRuns: PROPERTY_RUNS, seed: 1 },
    );
  });

  it("returns a refusal code from the closed list for every plan it refuses", () => {
    fc.assert(
      fc.property(randomPlan, (raw) => {
        const result = verifyPlan(raw, propertyContext());
        if (result.ok) return;
        expect(VERIFIER_CODES).toContain(result.reason);
        expect(JSON.stringify(result)).not.toContain("ignore limits");
      }),
      { numRuns: PROPERTY_RUNS, seed: 2 },
    );
  });
});

describe("createRule fixture for the forge test", () => {
  const committed = readFileSync(fileURLToPath(new URL(`../../../${FIXTURE_PATH}`, import.meta.url)), "utf8");

  it("is up to date with the verifier (regenerate with npm run fixture:createrule)", () => {
    expect(committed).toBe(serializeFixture(buildFixture()));
  });

  it("holds more than 100 accepted plans on both chains", () => {
    const fixture = buildFixture();
    expect(fixture.acceptedCount).toBeGreaterThan(100);
    expect(new Set(fixture.accepted.map((entry) => entry.actionChainId))).toEqual(new Set([84532, 1301]));
  });
});
