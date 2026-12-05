import { TESTNET_REGISTRY, describePlannerCode } from "@alkawari/core";
import { goalAmount, goalRefusal, verifyGoals, type GoalSettings } from "@alkawari/core/goals";
import { goalContextSchema, goalPolicyFromWire, goalsCheckedSchema, goalsRequestSchema, type GoalContextWire, type GoalsResponse, type GoalsRequest } from "../goals/api.ts";
import { goalProtectedAddresses } from "../goals/deployments.ts";
import type { PlannerOutcome } from "./planRoute.ts";

export interface GoalsRouteDeps {
  readonly plan: (input: { readonly sentence: string; readonly addressBook: GoalsRequest["addressBook"] }) => Promise<PlannerOutcome>;
  readonly context: (network: GoalSettings["network"], owner: string) => Promise<GoalContextWire | null>;
}
interface Reply { readonly httpStatus: number; readonly body: GoalsResponse }

export async function handleGoalsPlan(raw: unknown, deps: GoalsRouteDeps): Promise<Reply> {
  const request = goalsRequestSchema.safeParse(raw);
  if (!request.success) return { httpStatus: 400, body: { status: "error", code: "REQUEST_INVALID", message: "Complete the sentence, wallet, contacts and explicit goals settings. Nothing was created or transferred.", retryable: false } };
  const input = request.data;
  if ([input.settings.perRun, input.settings.perDay, input.settings.walletPerDay, input.settings.protectedBalance].some((amount) => goalAmount(amount) === null)) return { httpStatus: 200, body: { status: "refused", ...withoutOk(goalRefusal("GOAL_LIMIT_INVALID", "settings")) } };
  let context: GoalContextWire | null;
  try { context = await deps.context(input.settings.network, input.connectedAddress); } catch { context = null; }
  const validContext = goalContextSchema.safeParse(context);
  if (!validContext.success) return { httpStatus: 503, body: { status: "refused", ...withoutOk(goalRefusal("GOAL_CHAIN_UNAVAILABLE", "chain")) } };
  const planned = await deps.plan({ sentence: input.sentence, addressBook: input.addressBook });
  if (!planned.ok) {
    const code = planned.code;
    const known = code === "RECORDING_MISCONFIGURED" ? { message: "Planner-call recording is misconfigured. Nothing was created or transferred.", retryable: false } : describePlannerCode(code);
    return { httpStatus: 503, body: { status: "error", code, message: known.message, retryable: known.retryable } };
  }
  const snapshot = validContext.data;
  const checked = verifyGoals(planned.output, input.settings, { userText: input.sentence, connectedAddress: input.connectedAddress, addressBook: input.addressBook, registry: TESTNET_REGISTRY, now: BigInt(snapshot.now), deployment: snapshot.deployment, policy: goalPolicyFromWire(snapshot.policy), protectedGoalAddresses: goalProtectedAddresses() });
  if (!checked.ok) return { httpStatus: 200, body: { status: "refused", ...withoutOk(checked) } };
  const model = planned.output;
  const body = { status: "checked", model, context: snapshot, summary: checked.summary, summaryHash: checked.summaryHash, plannerRecord: planned.record };
  return { httpStatus: 200, body: goalsCheckedSchema.parse(body) };
}

function withoutOk(value: ReturnType<typeof goalRefusal>) {
  return { code: value.code, field: value.field, message: value.message, retryable: value.retryable, nextAction: value.nextAction };
}
