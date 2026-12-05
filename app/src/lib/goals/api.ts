import { getAddress, type Hex } from "viem";
import { PLANNER_CODES, TESTNET_REGISTRY } from "@alkawari/core";
import { GOAL_CODES, goalModelSchema, goalSettingsSchema, verifyGoals, type CheckedGoals, type GoalPolicyRead } from "@alkawari/core/goals";
import { z } from "zod";
import { planRequestSchema, plannerRecordSchema } from "../planApi.ts";
import { goalProtectedAddresses, goalsDeployment } from "./deployments.ts";

const uint = z.string().regex(/^(0|[1-9]\d*)$/);
const address = z.string().regex(/^0x[0-9a-fA-F]{40}$/).transform((value) => getAddress(value));
export const goalsRequestSchema = planRequestSchema.omit({ currentRule: true }).extend({ settings: goalSettingsSchema }).strict();
export type GoalsRequest = z.infer<typeof goalsRequestSchema>;
export const goalContextSchema = z.strictObject({ now: uint, deployment: z.strictObject({ executor: address, engine: address }).nullable(), policy: z.strictObject({ perDay: uint, protectedBalance: uint, version: uint, paused: z.boolean() }).nullable() });
export type GoalContextWire = z.infer<typeof goalContextSchema>;
export const goalsCheckedSchema = z.strictObject({ status: z.literal("checked"), model: goalModelSchema, context: goalContextSchema, summary: z.string().min(1), summaryHash: z.string().regex(/^0x[0-9a-fA-F]{64}$/).transform((value) => value as Hex), plannerRecord: plannerRecordSchema });
export const goalsResponseSchema = z.discriminatedUnion("status", [goalsCheckedSchema, z.strictObject({ status: z.literal("refused"), code: z.enum(GOAL_CODES), field: z.string(), message: z.string(), retryable: z.boolean(), nextAction: z.enum(["edit_fields", "rephrase", "wait_and_retry"]) }), z.strictObject({ status: z.literal("error"), code: z.enum([...PLANNER_CODES, "REQUEST_INVALID", "RECORDING_MISCONFIGURED"]), message: z.string(), retryable: z.boolean() })]);
export type GoalsResponse = z.infer<typeof goalsResponseSchema>;
export type GoalReview = { readonly request: GoalsRequest; readonly response: z.infer<typeof goalsCheckedSchema>; readonly checked: CheckedGoals };

export function goalPolicyFromWire(policy: GoalContextWire["policy"]): GoalPolicyRead | null {
  return policy === null ? null : { perDay: BigInt(policy.perDay), protectedBalance: BigInt(policy.protectedBalance), version: BigInt(policy.version), paused: policy.paused };
}

export function checkGoalResponse(request: GoalsRequest, response: z.infer<typeof goalsCheckedSchema>): GoalReview | null {
  const network = TESTNET_REGISTRY.chains.find((chain) => chain.network === request.settings.network);
  if (network === undefined) return null;
  const local = goalsDeployment(network.chainId);
  const remote = response.context.deployment;
  if ((local === null) !== (remote === null) || (local !== null && remote !== null && (local.executor.toLowerCase() !== remote.executor.toLowerCase() || local.engine.toLowerCase() !== remote.engine.toLowerCase()))) return null;
  const checked = verifyGoals(response.model, request.settings, { userText: request.sentence, connectedAddress: request.connectedAddress, addressBook: request.addressBook, registry: TESTNET_REGISTRY, now: BigInt(response.context.now), deployment: remote, policy: goalPolicyFromWire(response.context.policy), protectedGoalAddresses: goalProtectedAddresses() });
  return checked.ok && checked.summary === response.summary && checked.summaryHash === response.summaryHash ? { request, response, checked } : null;
}
