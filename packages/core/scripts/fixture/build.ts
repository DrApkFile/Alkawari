import fc from "fast-check";
import type { Hex } from "viem";
import { encodeCreateRule } from "../../src/encode/createRule.ts";
import type { VerifierCode } from "../../src/errors.ts";
import { verifyPlan } from "../../src/verify/verifyPlan.ts";
import { BYPASS_CASES } from "./bypass-cases.ts";
import { PROPERTY_NOW, PROPERTY_OWNER, PROPERTY_USER_TEXT, propertyContext, randomPlan } from "./arbitraries.ts";

export const FIXTURE_SEED = 20_261_127;
export const FIXTURE_SAMPLES = 3000;
export const FIXTURE_PATH = "contracts/test/fixtures/verified-plans.json";

interface AcceptedEntry {
  readonly id: string;
  readonly actionChainId: number;
  readonly calldata: Hex;
}

interface RejectedEntry {
  readonly id: string;
  readonly verifierCode: VerifierCode;
  readonly actionChainId: number;
  readonly calldata: Hex;
  readonly onchain: "reverts" | "accepts";
  readonly error: string;
}

export interface CreateRuleFixture {
  readonly generatedBy: string;
  readonly seed: number;
  readonly samples: number;
  readonly now: number;
  readonly owner: string;
  readonly userText: string;
  readonly acceptedCount: number;
  readonly accepted: readonly AcceptedEntry[];
  readonly refusedByCode: Readonly<Partial<Record<VerifierCode, number>>>;
  readonly rejectedCount: number;
  readonly rejected: readonly RejectedEntry[];
}

export function sampledPlans(): readonly unknown[] {
  return fc.sample(randomPlan, { seed: FIXTURE_SEED, numRuns: FIXTURE_SAMPLES });
}

function rejectedEntries(): RejectedEntry[] {
  return BYPASS_CASES.map((entry) => {
    const refused = verifyPlan(entry.refused, propertyContext());
    if (refused.ok || refused.reason !== entry.code) {
      throw new Error(`${entry.id}: expected ${entry.code}, got ${refused.ok ? "acceptance" : refused.reason}`);
    }
    const accepted = verifyPlan(entry.accepted, propertyContext());
    if (!accepted.ok) throw new Error(`${entry.id}: neighbour plan refused with ${accepted.reason}`);
    const bypassed = { ...accepted.plan, ruleInput: entry.bypass(accepted.plan.ruleInput) };
    return {
      id: entry.id,
      verifierCode: entry.code,
      actionChainId: accepted.plan.actionChainId,
      calldata: encodeCreateRule(bypassed).data,
      onchain: entry.error === null ? "accepts" : "reverts",
      error: entry.error ?? "",
    };
  });
}

export function buildFixture(): CreateRuleFixture {
  const accepted: AcceptedEntry[] = [];
  const refusedByCode: Partial<Record<VerifierCode, number>> = {};
  sampledPlans().forEach((raw, index) => {
    const result = verifyPlan(raw, propertyContext());
    if (result.ok) {
      const call = encodeCreateRule(result.plan);
      accepted.push({ id: `random-${index}`, actionChainId: call.chainId, calldata: call.data });
      return;
    }
    refusedByCode[result.reason] = (refusedByCode[result.reason] ?? 0) + 1;
  });
  const rejected = rejectedEntries();
  return {
    generatedBy: "npm run fixture:createrule (packages/core/scripts/write-createrule-fixture.ts)",
    seed: FIXTURE_SEED,
    samples: FIXTURE_SAMPLES,
    now: Number(PROPERTY_NOW),
    owner: PROPERTY_OWNER,
    userText: PROPERTY_USER_TEXT,
    acceptedCount: accepted.length,
    accepted,
    refusedByCode: Object.fromEntries(Object.entries(refusedByCode).sort(([a], [b]) => a.localeCompare(b))),
    rejectedCount: rejected.length,
    rejected,
  };
}

export function serializeFixture(fixture: CreateRuleFixture): string {
  return `${JSON.stringify(fixture, null, 2)}\n`;
}
