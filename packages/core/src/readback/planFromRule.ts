import { formatUnits } from "viem";
import { TESTNET_LIMITS } from "../limits.ts";
import { ActionKind, TriggerKind } from "../onchain.ts";
import { chainById, type Registry } from "../registry.ts";
import type { Plan } from "../schema/plan.ts";
import { SECONDS_PER_DAY } from "../solidity.ts";
import type { RecipientSource } from "../types.ts";
import type { RuleFields } from "./decode.ts";

export const CURRENT_ALERT_LABEL = "Current alert";

function networkOf(registry: Registry, chainId: bigint | number): string {
  const chain = chainById(registry, Number(chainId));
  if (chain === undefined) throw new Error(`planFromRule: chain ${chainId.toString()} is not in the registry`);
  return chain.network;
}

function recipientText(source: RecipientSource, address: string): string {
  switch (source.kind) {
    case "self":
      return "self";
    case "address_book":
      return `book:${source.label}`;
    case "user_text":
    case "none":
      return address;
  }
}

export function remainingDays(expiresAt: bigint, now: bigint, isSchedule: boolean): number {
  const left = expiresAt > now ? expiresAt - now : 0n;
  const days = (left + SECONDS_PER_DAY - 1n) / SECONDS_PER_DAY;
  const floor = days < 1n ? 1n : days;
  const capped = isSchedule && floor > TESTNET_LIMITS.MAX_SCHEDULE_EXPIRY_DAYS ? TESTNET_LIMITS.MAX_SCHEDULE_EXPIRY_DAYS : floor;
  return Number(capped);
}

function triggerOf(fields: RuleFields, registry: Registry): Plan["trigger"] {
  const input = fields.ruleInput;
  if (input.triggerKind === TriggerKind.SCHEDULE) return { type: "schedule", everySeconds: Number(input.everySeconds) };
  const network = networkOf(registry, input.triggerChainId);
  if (input.triggerKind === TriggerKind.NFT_SENT) {
    return { type: "nft_sent", network, contract: recipientText(fields.contractSource, input.triggerToken) };
  }
  const token = fields.display.triggerToken;
  if (token === null) throw new Error("planFromRule: payment trigger without a token");
  return {
    type: input.triggerKind === TriggerKind.APPROVAL_GIVEN ? "approval_given" : "token_received",
    network,
    token: token.symbol,
    minAmount: input.minAmount === 0n ? null : formatUnits(input.minAmount, token.decimals),
  };
}

function actionOf(fields: RuleFields, registry: Registry): Plan["action"] {
  const input = fields.ruleInput;
  const network = networkOf(registry, fields.actionChainId);
  if (input.actionKind === ActionKind.NOTIFY) return { type: "notify", network, label: CURRENT_ALERT_LABEL };
  const token = fields.display.actionToken;
  if (token === null) throw new Error("planFromRule: money action without a token");
  const recipient = recipientText(fields.recipientSource, input.recipient);
  if (input.actionKind === ActionKind.SEND_PERCENT) {
    return { type: "send_percent", network, token: token.symbol, percentBps: input.percentBps, recipient };
  }
  return { type: "send_fixed", network, token: token.symbol, amount: formatUnits(input.amount, token.decimals), recipient };
}

export function planFromRule(fields: RuleFields, now: bigint, registry: Registry): Plan {
  const input = fields.ruleInput;
  const token = fields.display.actionToken;
  const money = input.actionKind !== ActionKind.NOTIFY && token !== null;
  return {
    kind: "plan",
    trigger: triggerOf(fields, registry),
    action: actionOf(fields, registry),
    limits: {
      perRun: money ? formatUnits(input.perRun, token.decimals) : null,
      perDay: money ? formatUnits(input.perDay, token.decimals) : null,
      expiresInDays: remainingDays(input.expiresAt, now, input.triggerKind === TriggerKind.SCHEDULE),
      maxRuns: input.maxRuns === 0 ? null : input.maxRuns,
    },
  };
}
