import { z } from "zod";
import { ActionKind, TriggerKind, type VerifiedPlan } from "@alkawari/core";
import type { ChainRun } from "./smokeChain.ts";

const USDC_UNIT = 1_000_000n;
const NETWORK_CHAIN_IDS = { base: 84532, unichain: 1301 } as const;

export const smokeExpectation = z.object({
  outcome: z.literal("accept"),
  triggerType: z.literal("token_received"),
  triggerNetwork: z.enum(["base", "unichain"]),
  minAmount: z.null(),
  actionType: z.literal("send_percent"),
  actionNetwork: z.enum(["base", "unichain"]),
  percentBps: z.number().int(),
  recipient: z.object({ kind: z.literal("user_text"), address: z.string() }),
  syntheticTrigger: z.object({ amount: z.string(), expectedSent: z.string() }),
});

export type SmokeExpectation = z.infer<typeof smokeExpectation>;

export interface Check {
  readonly name: string;
  readonly expected: string;
  readonly actual: string;
  readonly pass: boolean;
}

function check(name: string, expected: unknown, actual: unknown): Check {
  const e = String(expected);
  const a = String(actual);
  return { name, expected: e, actual: a, pass: e === a };
}

export function wholeUsdc(text: string): bigint {
  return BigInt(text) * USDC_UNIT;
}

export function planChecks(plan: VerifiedPlan, summary: string, want: SmokeExpectation): Check[] {
  const input = plan.ruleInput;
  return [
    check("trigger kind", TriggerKind.TOKEN_RECEIVED, input.triggerKind),
    check("trigger chain", NETWORK_CHAIN_IDS[want.triggerNetwork], input.triggerChainId),
    check("minimum amount (0 = any)", 0n, input.minAmount),
    check("action kind", ActionKind.SEND_PERCENT, input.actionKind),
    check("action chain", NETWORK_CHAIN_IDS[want.actionNetwork], plan.actionChainId),
    check("percent (bps)", want.percentBps, input.percentBps),
    check("recipient", want.recipient.address.toLowerCase(), input.recipient.toLowerCase()),
    check("recipient source", want.recipient.kind, plan.recipientSource.kind),
    check("summary states the percent", true, summary.includes(`send ${String(want.percentBps / 100)}% of that payment`)),
    check("summary states the full recipient", true, summary.includes(input.recipient)),
  ];
}

export function executionChecks(run: ChainRun, want: SmokeExpectation): Check[] {
  const sent = wholeUsdc(want.syntheticTrigger.expectedSent);
  const executed = run.callbackEvents.filter((event) => event.name === "RuleExecuted");
  return [
    check("executor events", "RuleExecuted", run.callbackEvents.map((event) => event.name).join(",")),
    check("RuleExecuted ruleId", run.ruleId, executed[0]?.args["ruleId"]),
    check("RuleExecuted triggerKey", run.triggerKey, executed[0]?.args["triggerKey"]),
    check("RuleExecuted amount (base units)", sent, executed[0]?.args["amount"]),
    check("recipient USDC balance change (base units)", sent, run.recipientDelta),
  ];
}
