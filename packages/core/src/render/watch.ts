import { TriggerKind } from "../onchain.ts";
import { UINT256_MAX, ZERO_ADDRESS } from "../solidity.ts";
import type { RecipientSource, VerifiedPlan } from "../types.ts";
import { formatUnits } from "./format.ts";

export const ALERT_DELIVERY = "(sent to your Telegram if your notifier is running)";

export function isWatchPlan(plan: VerifiedPlan): boolean {
  const kind = plan.ruleInput.triggerKind;
  return kind === TriggerKind.NFT_SENT || kind === TriggerKind.APPROVAL_GIVEN;
}

function contractText(address: string, source: RecipientSource): string {
  return source.kind === "address_book" ? `"${source.label}" from your address book (${address})` : `contract ${address}`;
}

export function watchTriggerSentence(plan: VerifiedPlan): string {
  const input = plan.ruleInput;
  const chain = plan.display.triggerChainName ?? "";
  if (input.triggerKind === TriggerKind.NFT_SENT) {
    const from = contractText(input.triggerToken, plan.contractSource);
    return `When an NFT from ${from} leaves your wallet on ${chain} (you send it, sell it or it is burned),`;
  }
  const token = plan.display.triggerToken;
  if (token === null) throw new Error("renderSummary: approval watch has no token");
  const threshold = input.minAmount === 0n ? "any amount above 0" : `≥ ${formatUnits(input.minAmount, token.decimals)} ${token.symbol}`;
  return `When you give anyone approval to spend your ${token.symbol} on ${chain} (${threshold}),`;
}

export function watchActionSentence(): string {
  return `record an alert ${ALERT_DELIVERY}. This rule never moves money.`;
}

export function watchContractWarning(plan: VerifiedPlan): string | null {
  if (plan.ruleInput.triggerKind !== TriggerKind.NFT_SENT || plan.contractSource.kind !== "user_text") return null;
  return `CONTRACT YOU TYPED: Alkawari only checked that you typed ${plan.ruleInput.triggerToken}. When you create the rule, the chain checks that it says it is an ERC-721 contract.`;
}

export const AFTER_THE_FACT = "Alkawari reports this after it has happened; it can't stop or undo it.";

export interface WatchAlertToken {
  readonly symbol: string;
  readonly decimals: number;
}

export function watchAlertText(triggerKind: number, counterparty: string, value: bigint, token: WatchAlertToken | null): string {
  if (triggerKind === TriggerKind.NFT_SENT) {
    const burned = counterparty.toLowerCase() === ZERO_ADDRESS;
    return burned ? `NFT #${value.toString()} left your wallet: it was burned` : `NFT #${value.toString()} left your wallet to ${counterparty}`;
  }
  if (triggerKind === TriggerKind.APPROVAL_GIVEN) {
    const amount = value === UINT256_MAX ? "an unlimited amount" : token === null ? `${value.toString()} base units` : `${formatUnits(value, token.decimals)} ${token.symbol}`;
    return `you approved ${counterparty} to spend ${amount}${token === null ? "" : ` of your ${token.symbol}`}`;
  }
  return `a watch event of unknown kind ${triggerKind} (value ${value.toString()}, counterparty ${counterparty})`;
}
