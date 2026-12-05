import { isAddressEqual, type Address } from "viem";
import { resolveRecipient } from "../verify/recipient.ts";
import { goalRefusal, type GoalRefusal } from "./errors.ts";
import { goalAmount } from "./amounts.ts";
import { GOAL_LIMITS } from "./limits.ts";
import type { GoalModel, GoalSettings } from "./schema.ts";
import type { GoalVerifyContext, VerifiedGoalItem } from "./types.ts";

export function verifyGoalItems(model: GoalModel, settings: GoalSettings, ctx: GoalVerifyContext, owner: Address, maximum: bigint, perRun: bigint, walletPerDay: bigint): { readonly ok: true; readonly items: readonly VerifiedGoalItem[] } | GoalRefusal {
  const result: VerifiedGoalItem[] = [];
  const labels = new Set<string>();
  let sawSavings = false;
  for (const [index, item] of model.items.entries()) {
    const field = `items.${index}`;
    const label = item.label.trim();
    const normalized = label.toLowerCase();
    if (label !== item.label || label.length === 0 || /\p{C}/u.test(label) || new TextEncoder().encode(label).length > GOAL_LIMITS.MAX_LABEL_BYTES || labels.has(normalized) || !ctx.userText.toLowerCase().includes(normalized)) return goalRefusal("GOAL_LABEL_INVALID", `${field}.label`);
    labels.add(normalized);
    const recipient = resolveRecipient({ type: "send_fixed", network: settings.network, token: "USDC", amount: item.target, recipient: item.recipient }, { userText: ctx.userText, owner, addressBook: ctx.addressBook, registry: ctx.registry });
    if (!recipient.ok) return goalRefusal(recipient.reason === "RECIPIENT_NOT_FROM_USER" ? "GOAL_RECIPIENT_NOT_FROM_USER" : "GOAL_RECIPIENT_INVALID", `${field}.recipient`);
    const address = recipient.value.address;
    if (isAddressEqual(address, owner) || ctx.protectedGoalAddresses.some((protectedAddress) => isAddressEqual(address, protectedAddress)) || (ctx.deployment !== null && (isAddressEqual(address, ctx.deployment.executor) || isAddressEqual(address, ctx.deployment.engine)))) return goalRefusal("GOAL_RECIPIENT_INVALID", `${field}.recipient`);
    const target = goalAmount(item.target);
    if (target === null || target === 0n || target > maximum * BigInt(GOAL_LIMITS.MAX_INTERVAL_DAYS)) return goalRefusal("GOAL_TARGET_INVALID", `${field}.target`);
    const intervalSeconds = item.repeatDays === null ? 0n : BigInt(item.repeatDays) * GOAL_LIMITS.SECONDS_PER_DAY;
    if (intervalSeconds === 0n) sawSavings = true;
    else {
      if (sawSavings) return goalRefusal("GOAL_PRIORITY_INVALID", field);
      if (target > perRun || target > walletPerDay) return goalRefusal("GOAL_BILL_TOO_LARGE", `${field}.target`);
    }
    result.push({ label, recipient: address, recipientSource: recipient.value.source, target, intervalSeconds });
  }
  return { ok: true, items: result };
}
