import { getAddress, isAddress, maxUint64, zeroAddress } from "viem";
import { TESTNET_LIMITS } from "../limits.ts";
import { TriggerKind } from "../onchain.ts";
import { goalRefusal, type GoalRefusal } from "./errors.ts";
import { goalAmount } from "./amounts.ts";
import { verifyGoalItems } from "./items.ts";
import { GOAL_LIMITS } from "./limits.ts";
import { goalModelSchema, goalSettingsSchema } from "./schema.ts";
import { checkedGoals } from "./summary.ts";
import type { CheckedGoals, GoalTerms, GoalVerifyContext } from "./types.ts";

export function verifyGoals(rawModel: unknown, rawSettings: unknown, ctx: GoalVerifyContext): CheckedGoals | GoalRefusal {
  const settings = goalSettingsSchema.safeParse(rawSettings);
  if (!settings.success || !isAddress(ctx.connectedAddress, { strict: true }) || ctx.registry.environment !== "testnet" || ctx.now < 0n || ctx.now > maxUint64 - TESTNET_LIMITS.DEFAULT_EXPIRY_DAYS * GOAL_LIMITS.SECONDS_PER_DAY || ctx.userText.length === 0 || ctx.userText.length > GOAL_LIMITS.MAX_TEXT_CHARS) return goalRefusal("GOAL_INPUT_INVALID", "settings");
  if (/\bmonthly\b|\b(?:every|per)\s+(?:calendar\s+)?month\b/i.test(ctx.userText)) return goalRefusal("GOAL_MONTH_UNSUPPORTED", "items.repeatDays");
  const model = goalModelSchema.safeParse(rawModel);
  if (!model.success) return goalRefusal("GOAL_MODEL_INVALID", "model");
  if (model.data.kind === "refusal") return goalRefusal("GOAL_MODEL_REFUSED", "model");
  const candidate = model.data;
  const value = settings.data;
  const chain = ctx.registry.chains.find((entry) => entry.network === value.network);
  const tokens = chain?.tokens.filter((token) => token.symbol === "USDC" && token.decimals === GOAL_LIMITS.USDC_DECIMALS);
  const token = tokens?.[0];
  if (chain === undefined || tokens?.length !== 1 || token === undefined) return goalRefusal("GOAL_INPUT_INVALID", "settings.network");
  const owner = getAddress(ctx.connectedAddress);
  if (owner === zeroAddress) return goalRefusal("GOAL_INPUT_INVALID", "connectedAddress");
  const perRun = goalAmount(value.perRun);
  const perDay = goalAmount(value.perDay);
  const walletPerDay = goalAmount(value.walletPerDay);
  const protectedBalance = goalAmount(value.protectedBalance);
  const maximum = TESTNET_LIMITS.PRODUCT_MAX_PER_DAY * 10n ** BigInt(GOAL_LIMITS.USDC_DECIMALS);
  if (perRun === null || perDay === null || walletPerDay === null || protectedBalance === null || perRun === 0n || perRun > perDay || perDay > maximum || walletPerDay === 0n || walletPerDay > maximum || protectedBalance > maximum * TESTNET_LIMITS.DEFAULT_EXPIRY_DAYS) return goalRefusal("GOAL_LIMIT_INVALID", "settings");
  if (ctx.deployment !== null && ctx.policy === null) return goalRefusal("GOAL_CHAIN_UNAVAILABLE", "policy");
  const policy = ctx.policy;
  if (policy !== null && (policy.version < 0n || policy.version > maxUint64 || (policy.version > 0n && (walletPerDay !== policy.perDay || protectedBalance !== policy.protectedBalance)))) return goalRefusal("GOAL_POLICY_CHANGED", "settings.walletPerDay");
  const items = verifyGoalItems(candidate, value, ctx, owner, maximum, perRun, walletPerDay);
  if (!items.ok) return items;
  const expiresAt = ctx.now + BigInt(value.expiresInDays) * GOAL_LIMITS.SECONDS_PER_DAY;
  let trigger: Pick<GoalTerms, "triggerKind" | "triggerChainId" | "triggerToken" | "minAmount" | "everySeconds">;
  let triggerChainName: string | null = null;
  if (candidate.trigger.type === "schedule") {
    const everySeconds = BigInt(candidate.trigger.everySeconds);
    if (everySeconds < TESTNET_LIMITS.MIN_SCHEDULE_SECONDS || everySeconds >= expiresAt - ctx.now || BigInt(value.expiresInDays) > TESTNET_LIMITS.MAX_SCHEDULE_EXPIRY_DAYS) return goalRefusal("GOAL_TRIGGER_UNSUPPORTED", "trigger.everySeconds");
    trigger = { triggerKind: TriggerKind.SCHEDULE, triggerChainId: 0n, triggerToken: zeroAddress, minAmount: 0n, everySeconds };
  } else {
    const originNetwork = candidate.trigger.network;
    const origin = ctx.registry.chains.find((entry) => entry.network === originNetwork);
    const originToken = origin?.tokens.find((entry) => entry.symbol === "USDC" && entry.decimals === GOAL_LIMITS.USDC_DECIMALS);
    if (origin === undefined || originToken === undefined || !chain.triggerPairings.some((pair) => pair.triggerChainId === origin.chainId && pair.triggerToken.toLowerCase() === originToken.address.toLowerCase() && pair.actionToken.toLowerCase() === token.address.toLowerCase())) return goalRefusal("GOAL_TRIGGER_UNSUPPORTED", "trigger.network");
    const minAmount = candidate.trigger.minAmount === null ? 0n : goalAmount(candidate.trigger.minAmount);
    if (minAmount === null) return goalRefusal("GOAL_TRIGGER_UNSUPPORTED", "trigger.minAmount");
    triggerChainName = origin.name;
    trigger = { triggerKind: TriggerKind.TOKEN_RECEIVED, triggerChainId: BigInt(origin.chainId), triggerToken: originToken.address, minAmount, everySeconds: 0n };
  }
  return checkedGoals({ owner, chainId: chain.chainId, chainName: chain.name, triggerChainName, token: token.address, deployment: ctx.deployment, policyPaused: policy?.paused ?? null, terms: { ...trigger, perRun, perDay, expiresAt, walletPerDay, protectedBalance, expectedPolicyVersion: ctx.deployment === null ? null : policy?.version ?? null }, items: items.items, approval: walletPerDay * BigInt(value.expiresInDays) });
}
