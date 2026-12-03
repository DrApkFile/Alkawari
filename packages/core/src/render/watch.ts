import { TriggerKind } from "../onchain.ts";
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
