import { z } from "zod";
import {
  describePlannerCode,
  describeVerifierCode,
  encodeApprove,
  encodeCreateRule,
  verifyPlan,
  type PlannerCode,
  type Registry,
  type VerifyAccepted,
  type VerifyResult,
} from "@alkawari/core";
import {
  newAddressWarnings,
  planRequestSchema,
  type ErrorResponse,
  type PlannerRecordStatus,
  type PlanRequest,
  type PlanResponse,
  type RefusedResponse,
  type VerifiedResponse,
} from "../planApi.ts";
import { RECORDS_ENV } from "./recording.ts";

export type PlannerOutcome =
  | { readonly ok: true; readonly output: unknown; readonly record: PlannerRecordStatus }
  | { readonly ok: false; readonly code: PlannerCode | "RECORDING_MISCONFIGURED"; readonly record: PlannerRecordStatus };

export interface PlanRouteDeps {
  readonly plan: (input: {
    readonly sentence: string;
    readonly addressBook: PlanRequest["addressBook"];
    readonly currentRule?: PlanRequest["currentRule"];
  }) => Promise<PlannerOutcome>;
  readonly chainNow: (chainId: number) => Promise<bigint | null>;
  readonly registry: Registry;
  readonly firstChainId: number;
}

export type ChainDeps = Omit<PlanRouteDeps, "plan">;

export interface RouteReply {
  readonly httpStatus: number;
  readonly body: PlanResponse;
}

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

const modelRefusalText = z.object({ kind: z.literal("refusal"), explanation: z.string() });

function aiSaid(output: unknown): string | null {
  const refusal = modelRefusalText.safeParse(output);
  if (refusal.success) return refusal.data.explanation;
  if (typeof output === "string") return output;
  return output === null || output === undefined ? null : JSON.stringify(output, null, 2);
}

function errorReply(httpStatus: number, body: ErrorResponse): RouteReply {
  return { httpStatus, body };
}

const REQUEST_INVALID: Omit<ErrorResponse, "plannerRecord"> = {
  status: "error",
  code: "REQUEST_INVALID",
  message: "The request was missing a sentence, a connected wallet or a valid address book. Nothing was created and no funds moved.",
  retryable: false,
  nextAction: "rephrase",
};

const CHAIN_TIME_UNAVAILABLE: Omit<ErrorResponse, "plannerRecord"> = {
  status: "error",
  code: "CHAIN_TIME_UNAVAILABLE",
  message: "Could not read the latest block time from the testnet, so the plan was not checked. Nothing was created and no funds moved.",
  retryable: true,
  nextAction: "wait_and_retry",
};

const RECORDING_MISCONFIGURED: Omit<ErrorResponse, "plannerRecord"> = {
  status: "error",
  code: "RECORDING_MISCONFIGURED",
  message: `The server setting ${RECORDS_ENV} must be "on" or "off", so the planner was not called. Nothing was created and no funds moved.`,
  retryable: false,
  nextAction: "contact_support",
};

function verified(result: VerifyAccepted, now: bigint, output: unknown, record: PlannerRecordStatus): VerifiedResponse {
  const plan = result.plan;
  const approve = encodeApprove(plan);
  const create = encodeCreateRule(plan);
  const token = plan.display.actionToken;
  return {
    status: "verified",
    summary: result.summary,
    newAddressWarnings: newAddressWarnings(result.summary),
    owner: plan.owner,
    actionChainId: plan.actionChainId,
    actionChainName: plan.display.actionChainName,
    executor: plan.executor,
    now: now.toString(),
    approval: approve === null || token === null ? null : { token: approve.to, amount: approve.amount.toString(), symbol: token.symbol, decimals: token.decimals },
    approve: approve === null ? null : { chainId: approve.chainId, to: approve.to, data: approve.data },
    createRule: { chainId: create.chainId, to: create.to, data: create.data },
    notes: { limitsSource: plan.limitsSource, approvalDays: plan.approval.days.toString() },
    aiSaid: aiSaid(output),
    plannerRecord: record,
  };
}

function refused(result: Exclude<VerifyResult, VerifyAccepted>, output: unknown, record: PlannerRecordStatus): RefusedResponse {
  const description = describeVerifierCode(result.reason);
  return {
    status: "refused",
    code: result.reason,
    message: description.message,
    nextAction: description.nextAction,
    field: result.field,
    modelReason: result.modelReason ?? null,
    aiSaid: aiSaid(output),
    plannerRecord: record,
  };
}

export function verifierText(request: PlanRequest): string {
  const current = request.currentRule?.action;
  if (current === undefined || current.type === "notify" || !current.recipient.startsWith("0x")) return request.sentence;
  return `${request.sentence}\n${current.recipient}`;
}

export async function verifyOnActionChain(output: unknown, request: PlanRequest, deps: ChainDeps, record: PlannerRecordStatus): Promise<RouteReply> {
  const context = (now: bigint) => ({
    userText: verifierText(request),
    connectedAddress: request.connectedAddress,
    addressBook: request.addressBook,
    environment: "testnet" as const,
    now,
    registry: deps.registry,
  });
  const firstNow = await deps.chainNow(deps.firstChainId);
  if (firstNow === null) return errorReply(HTTP_UNAVAILABLE, { ...CHAIN_TIME_UNAVAILABLE, plannerRecord: record });
  const first = verifyPlan(output, context(firstNow));
  if (!first.ok) return { httpStatus: HTTP_OK, body: refused(first, output, record) };
  if (first.plan.actionChainId === deps.firstChainId) return { httpStatus: HTTP_OK, body: verified(first, firstNow, output, record) };
  const actionNow = await deps.chainNow(first.plan.actionChainId);
  if (actionNow === null) return errorReply(HTTP_UNAVAILABLE, { ...CHAIN_TIME_UNAVAILABLE, plannerRecord: record });
  const second = verifyPlan(output, context(actionNow));
  if (!second.ok) return { httpStatus: HTTP_OK, body: refused(second, output, record) };
  return { httpStatus: HTTP_OK, body: verified(second, actionNow, output, record) };
}

export async function handlePlan(body: unknown, deps: PlanRouteDeps): Promise<RouteReply> {
  const request = planRequestSchema.safeParse(body);
  if (!request.success) return errorReply(HTTP_BAD_REQUEST, { ...REQUEST_INVALID, plannerRecord: null });
  const { sentence, addressBook, currentRule } = request.data;
  const planned = await deps.plan(currentRule === undefined ? { sentence, addressBook } : { sentence, addressBook, currentRule });
  if (!planned.ok) {
    if (planned.code === "RECORDING_MISCONFIGURED") return errorReply(HTTP_UNAVAILABLE, { ...RECORDING_MISCONFIGURED, plannerRecord: planned.record });
    const { message, retryable, nextAction } = describePlannerCode(planned.code);
    const httpStatus = planned.code === "PLANNER_NOT_CONFIGURED" ? HTTP_UNAVAILABLE : HTTP_BAD_GATEWAY;
    return errorReply(httpStatus, { status: "error", code: planned.code, message, retryable, nextAction, plannerRecord: planned.record });
  }
  return verifyOnActionChain(planned.output, request.data, deps, planned.record);
}
