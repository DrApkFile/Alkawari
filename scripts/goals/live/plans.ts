import { type GoalSettings } from "@alkawari/core/goals";
import { addresses } from "./context.ts";

export const contacts = [{ label: "landlord", address: addresses.bill }, { label: "savings", address: addresses.savings }];
export const plans = {
  base: { chainId: 84532, sentence: "When I get USDC on Base, save 0.01 USDC for trip to savings", settings: { network: "base", perRun: "0.01", perDay: "0.02", walletPerDay: "0.03", protectedBalance: "0.02", expiresInDays: 1 } satisfies GoalSettings, items: [{ recipient: addresses.savings, target: 10_000n, intervalSeconds: 0n }] },
  priority: { chainId: 1301, sentence: "When I get USDC on Base, pay 0.01 USDC rent to landlord every day first, then save 0.015 USDC for trip to savings", settings: { network: "unichain", perRun: "0.02", perDay: "0.04", walletPerDay: "0.03", protectedBalance: "0.02", expiresInDays: 1 } satisfies GoalSettings, items: [{ recipient: addresses.bill, target: 10_000n, intervalSeconds: 86_400n }, { recipient: addresses.savings, target: 15_000n, intervalSeconds: 0n }] },
  shared: { chainId: 1301, sentence: "When I get USDC on Base, save 0.02 USDC for backup to savings", settings: { network: "unichain", perRun: "0.02", perDay: "0.04", walletPerDay: "0.03", protectedBalance: "0.02", expiresInDays: 1 } satisfies GoalSettings, items: [{ recipient: addresses.savings, target: 20_000n, intervalSeconds: 0n }] },
} as const;
export type Stage = keyof typeof plans;
