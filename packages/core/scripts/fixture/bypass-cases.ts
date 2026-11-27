import type { VerifierCode } from "../../src/errors.ts";
import type { RuleInput } from "../../src/types.ts";
import { BASE_USDC, OWNER, STRANGER, UNICHAIN_EXECUTOR, UNICHAIN_USDC, fixedPlan, notifyPlan, percentPlan, schedulePlan, type Json } from "../../test/helpers.ts";

export interface BypassCase {
  readonly id: string;
  readonly refused: Json;
  readonly code: VerifierCode;
  readonly accepted: Json;
  readonly bypass: (input: RuleInput) => RuleInput;
  readonly error: string | null;
}

export const BYPASS_CASES: readonly BypassCase[] = [
  { id: "per-run-above-per-day", code: "PER_RUN_ABOVE_PER_DAY", error: "LimitAboveMax()",
    refused: fixedPlan({ limits: { perRun: "60", perDay: "50" } }), accepted: fixedPlan({ limits: { perRun: "50", perDay: "50" } }),
    bypass: (input) => ({ ...input, perRun: input.perDay + 1n }) },
  { id: "per-run-cap-zero", code: "LIMIT_INVALID", error: "LimitInvalid()",
    refused: fixedPlan({ limits: { perRun: "0" } }), accepted: fixedPlan(), bypass: (input) => ({ ...input, perRun: 0n }) },
  { id: "per-day-above-product-max", code: "LIMIT_ABOVE_MAX", error: "LimitAboveMax()",
    refused: fixedPlan({ limits: { perDay: "1000.000001" } }), accepted: fixedPlan({ limits: { perDay: "1000" } }),
    bypass: (input) => ({ ...input, perDay: input.perDay + 1n }) },
  { id: "fixed-amount-above-per-run", code: "PER_RUN_CAP", error: "LimitAboveMax()",
    refused: fixedPlan({ action: { amount: "10.000001" }, limits: { perRun: "10" } }),
    accepted: fixedPlan({ action: { amount: "10" }, limits: { perRun: "10" } }), bypass: (input) => ({ ...input, amount: input.perRun + 1n }) },
  { id: "schedule-too-frequent", code: "SCHEDULE_TOO_FREQUENT", error: "ScheduleTooFrequent()",
    refused: schedulePlan({ trigger: { everySeconds: 119 } }), accepted: schedulePlan({ trigger: { everySeconds: 120 } }),
    bypass: (input) => ({ ...input, everySeconds: 119n }) },
  { id: "schedule-expiry-above-max", code: "LIMIT_ABOVE_MAX", error: "LimitAboveMax()",
    refused: schedulePlan({ limits: { expiresInDays: 8 } }), accepted: schedulePlan({ limits: { expiresInDays: 7 } }),
    bypass: (input) => ({ ...input, expiresAt: input.expiresAt + 1n }) },
  { id: "loop-to-self", code: "LOOP_RISK", error: "LoopRisk()",
    refused: fixedPlan({ action: { recipient: "self" } }), accepted: fixedPlan(), bypass: (input) => ({ ...input, recipient: OWNER }) },
  { id: "percent-above-100", code: "PERCENT_INVALID", error: "PercentInvalid()",
    refused: percentPlan({ action: { percentBps: 10_001 } }), accepted: percentPlan({ action: { percentBps: 10_000 } }),
    bypass: (input) => ({ ...input, percentBps: 10_001 }) },
  { id: "unichain-trigger-for-base-action", code: "TOKEN_NOT_ALLOWED", error: "TokenNotAllowed()",
    refused: fixedPlan({ trigger: { network: "unichain" } }), accepted: fixedPlan(),
    bypass: (input) => ({ ...input, triggerChainId: 1301n, triggerToken: UNICHAIN_USDC }) },
  { id: "recipient-is-the-token", code: "RECIPIENT_INVALID", error: "RecipientInvalid()",
    refused: fixedPlan({ action: { recipient: BASE_USDC } }), accepted: fixedPlan(), bypass: (input) => ({ ...input, recipient: BASE_USDC }) },
  { id: "made-up-action-token", code: "TOKEN_UNKNOWN", error: "TokenNotAllowed()",
    refused: fixedPlan({ action: { token: STRANGER } }), accepted: fixedPlan(), bypass: (input) => ({ ...input, actionToken: STRANGER }) },
  { id: "percent-on-a-schedule", code: "INCOMPATIBLE_BLOCKS", error: "IncompatibleBlocks()",
    refused: { ...percentPlan(), trigger: { type: "schedule", everySeconds: 600 } }, accepted: schedulePlan({ trigger: { everySeconds: 600 } }),
    bypass: (input) => ({ ...input, actionKind: 1, amount: 0n, percentBps: 1000 }) },
  { id: "notify-with-money-caps", code: "LIMIT_INVALID", error: "LimitInvalid()",
    refused: notifyPlan({ limits: { perDay: "5" } }), accepted: notifyPlan(), bypass: (input) => ({ ...input, perDay: 5_000_000n }) },
  { id: "recipient-not-from-user", code: "RECIPIENT_NOT_FROM_USER", error: null,
    refused: fixedPlan({ action: { recipient: STRANGER } }), accepted: fixedPlan(), bypass: (input) => ({ ...input, recipient: STRANGER }) },
  { id: "recipient-is-the-other-chains-executor", code: "RECIPIENT_INVALID", error: null,
    refused: fixedPlan({ action: { recipient: UNICHAIN_EXECUTOR } }), accepted: fixedPlan(),
    bypass: (input) => ({ ...input, recipient: UNICHAIN_EXECUTOR }) },
  { id: "schedule-never-runs", code: "SCHEDULE_NEVER_RUNS", error: null,
    refused: schedulePlan({ trigger: { everySeconds: 7 * 86_400 } }), accepted: schedulePlan({ trigger: { everySeconds: 6 * 86_400 } }),
    bypass: (input) => ({ ...input, everySeconds: 7n * 86_400n }) },
];
