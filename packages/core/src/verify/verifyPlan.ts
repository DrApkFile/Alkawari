import { isWatchTrigger, plannerOutputSchema, type Plan } from "../schema/plan.ts";
import { APPROVAL_BUDGET_MAX_DAYS, TESTNET_LIMITS } from "../limits.ts";
import { ActionKind, TriggerKind } from "../onchain.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import { renderSummary } from "../render/summary.ts";
import type { TokenEntry } from "../registry.ts";
import type { ApprovalBudget, DisplayToken, RuleInput, VerifiedPlan, VerifyContext, VerifyResult } from "../types.ts";
import { checkCompatibility, resolveAmounts, type ResolvedAmounts } from "./amounts-step.ts";
import { resolveChains, type ResolvedChains } from "./chains.ts";
import { checkContext, type CheckedContext } from "./context.ts";
import { resolveLimits, type ResolvedLimits } from "./limits.ts";
import { resolveRecipient, type ResolvedRecipient } from "./recipient.ts";
import { pass, refuse, type Checked } from "./result.ts";
import { verifyWatch } from "./watch.ts";

const ACTION_KINDS = { send_percent: ActionKind.SEND_PERCENT, send_fixed: ActionKind.SEND_FIXED, notify: ActionKind.NOTIFY } as const;

interface Parts {
  readonly plan: Plan;
  readonly context: CheckedContext;
  readonly chains: ResolvedChains;
  readonly recipient: ResolvedRecipient;
  readonly amounts: ResolvedAmounts;
  readonly limits: ResolvedLimits;
}

function checkLoop(parts: Omit<Parts, "amounts" | "limits">): Checked<null> {
  const { plan, chains, recipient, context } = parts;
  if (plan.action.type === "notify" || chains.trigger === null || chains.actionToken === null) return pass(null);
  const sameChain = chains.trigger.chain.chainId === chains.actionChain.chainId;
  const sameToken = chains.trigger.token.address === chains.actionToken.address;
  return sameChain && sameToken && recipient.address === context.owner ? refuse("LOOP_RISK", "action.recipient") : pass(null);
}

function checkSchedule(plan: Plan, now: bigint, expiresAt: bigint): Checked<bigint> {
  if (plan.trigger.type !== "schedule") return pass(0n);
  const every = BigInt(plan.trigger.everySeconds);
  if (every < TESTNET_LIMITS.MIN_SCHEDULE_SECONDS) return refuse("SCHEDULE_TOO_FREQUENT", "trigger.everySeconds");
  if (now + every >= expiresAt) return refuse("SCHEDULE_NEVER_RUNS", "trigger.everySeconds");
  return pass(every);
}

function toRuleInput(parts: Parts, everySeconds: bigint): RuleInput {
  const { plan, chains, recipient, amounts, limits } = parts;
  const trigger = chains.trigger;
  return {
    triggerKind: trigger === null ? TriggerKind.SCHEDULE : TriggerKind.TOKEN_RECEIVED,
    triggerChainId: trigger === null ? 0n : BigInt(trigger.chain.chainId),
    triggerToken: trigger === null ? ZERO_ADDRESS : trigger.token.address,
    minAmount: amounts.minAmount,
    everySeconds,
    actionKind: ACTION_KINDS[plan.action.type],
    actionToken: chains.actionToken === null ? ZERO_ADDRESS : chains.actionToken.address,
    recipient: recipient.address,
    amount: amounts.amount,
    percentBps: amounts.percentBps,
    perRun: limits.perRun,
    perDay: limits.perDay,
    expiresAt: limits.expiresAt,
    maxRuns: limits.maxRuns,
  };
}

function displayToken(token: TokenEntry | null): DisplayToken | null {
  return token === null ? null : { symbol: token.symbol, decimals: token.decimals };
}

function approvalBudget(parts: Parts): ApprovalBudget {
  const { chains, limits } = parts;
  const days = limits.expiryDays < APPROVAL_BUDGET_MAX_DAYS ? limits.expiryDays : APPROVAL_BUDGET_MAX_DAYS;
  const token = chains.actionToken === null ? ZERO_ADDRESS : chains.actionToken.address;
  return { token, amount: limits.perDay * days, perDay: limits.perDay, days };
}

function toVerifiedPlan(parts: Parts, everySeconds: bigint): VerifiedPlan {
  const { chains, context } = parts;
  return {
    environment: "testnet",
    owner: context.owner,
    actionChainId: chains.actionChain.chainId,
    executor: chains.actionChain.executor,
    ruleInput: toRuleInput(parts, everySeconds),
    limitsSource: parts.limits.source,
    recipientSource: parts.recipient.source,
    contractSource: { kind: "none" },
    approval: approvalBudget(parts),
    display: {
      triggerChainName: chains.trigger === null ? null : chains.trigger.chain.name,
      triggerToken: displayToken(chains.trigger === null ? null : chains.trigger.token),
      actionChainName: chains.actionChain.name,
      actionToken: displayToken(chains.actionToken),
    },
  };
}

function verifyParsed(plan: Plan, context: CheckedContext): Checked<VerifiedPlan> {
  if (isWatchTrigger(plan.trigger)) return verifyWatch(plan, plan.trigger, context);
  const chains = resolveChains(plan, context.registry);
  if (!chains.ok) return chains;
  const recipient = resolveRecipient(plan.action, context);
  if (!recipient.ok) return recipient;
  const compatible = checkCompatibility(plan, chains.value);
  if (!compatible.ok) return compatible;
  const amounts = resolveAmounts(plan, chains.value);
  if (!amounts.ok) return amounts;
  const actionToken = chains.value.actionToken;
  const limits = resolveLimits(plan, actionToken === null ? 0 : actionToken.decimals, context.now, TESTNET_LIMITS);
  if (!limits.ok) return limits;
  const base = { plan, context, chains: chains.value, recipient: recipient.value };
  const loop = checkLoop(base);
  if (!loop.ok) return loop;
  const schedule = checkSchedule(plan, context.now, limits.value.expiresAt);
  if (!schedule.ok) return schedule;
  return pass(toVerifiedPlan({ ...base, amounts: amounts.value, limits: limits.value }, schedule.value));
}

function issuePath(issues: readonly { readonly path: readonly PropertyKey[] }[]): string {
  const first = issues[0];
  return first === undefined ? "plan" : first.path.map(String).join(".");
}

export function verifyPlan(raw: unknown, context: VerifyContext): VerifyResult {
  const checkedContext = checkContext(context);
  if (!checkedContext.ok) return checkedContext;
  const parsed = plannerOutputSchema.safeParse(raw);
  if (!parsed.success) return refuse("MODEL_OUTPUT_INVALID", issuePath(parsed.error.issues));
  if (parsed.data.kind === "refusal") {
    return { ok: false, reason: "MODEL_REFUSED", field: "reason", modelReason: parsed.data.reason };
  }
  const verified = verifyParsed(parsed.data, checkedContext.value);
  if (!verified.ok) return verified;
  return { ok: true, plan: verified.value, summary: renderSummary(verified.value) };
}
