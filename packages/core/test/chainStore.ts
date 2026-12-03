import { decodeFunctionData, type Address } from "viem";
import { CREATE_RULE_ABI, encodeCreateRule } from "../src/encode/createRule.ts";
import { TriggerKind } from "../src/onchain.ts";
import {
  SCHEDULE_SUBSCRIPTION_KEY,
  tokenSubscriptionKey,
  watchSubscriptionKey,
  type ChainRule,
  type ChainRuleView,
  type CreatedLog,
} from "../src/readback/chainRule.ts";
import type { SigningNotes } from "../src/readback/decode.ts";
import type { VerifiedPlan } from "../src/types.ts";

export interface StoredRule {
  readonly rule: ChainRule;
  readonly created: CreatedLog;
}

export function storeAsExecutor(calldataPlan: VerifiedPlan, owner: Address): StoredRule {
  const input = decodeFunctionData({ abi: CREATE_RULE_ABI, data: encodeCreateRule(calldataPlan).data }).args[0];
  const isSchedule = input.triggerKind === TriggerKind.SCHEDULE;
  const isWatch = input.triggerKind === TriggerKind.NFT_SENT || input.triggerKind === TriggerKind.APPROVAL_GIVEN;
  const subscriptionKey = isSchedule
    ? SCHEDULE_SUBSCRIPTION_KEY
    : isWatch
      ? watchSubscriptionKey(input.triggerKind, input.triggerChainId, input.triggerToken, owner)
      : tokenSubscriptionKey(input.triggerChainId, input.triggerToken, owner);
  return {
    rule: {
      owner,
      triggerKind: input.triggerKind,
      actionKind: input.actionKind,
      paused: false,
      cancelled: false,
      percentBps: input.percentBps,
      maxRuns: input.maxRuns,
      actionToken: input.actionToken,
      expiresAt: input.expiresAt,
      runs: 0,
      recipient: input.recipient,
      dayIndex: 0n,
      amount: input.amount,
      perRun: input.perRun,
      perDay: input.perDay,
      spentInDay: 0n,
      subscriptionKey,
    },
    created: {
      owner,
      triggerKind: input.triggerKind,
      triggerChainId: input.triggerChainId,
      triggerContract: input.triggerToken,
      minAmount: input.minAmount,
      everySeconds: input.everySeconds,
      expiresAt: input.expiresAt,
    },
  };
}

export function notesOf(plan: VerifiedPlan): SigningNotes {
  return { limitsSource: plan.limitsSource, approvalDays: plan.approval.days };
}

export function viewOf(stored: StoredRule, createdAt: bigint): ChainRuleView {
  const { created, rule } = stored;
  const firstRunAt = created.triggerKind === TriggerKind.SCHEDULE ? createdAt + created.everySeconds : 0n;
  return {
    ...rule,
    triggerChainId: created.triggerChainId,
    triggerContract: created.triggerContract,
    minAmount: created.minAmount,
    everySeconds: created.everySeconds,
    firstRunAt,
    createdAt,
  };
}
