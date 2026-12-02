import { describePlannerCode, type PlannerCode } from "@alkawari/core";
import { breakRequestSchema, QUOTA_EXHAUSTED_MESSAGE, ATTEMPT_KIND, type Attempt, type BreakResponse, type Verdict } from "../break/breakApi.ts";
import { DEMO_ADDRESS_BOOK, DEMO_OWNER } from "../break/demo.ts";
import { withoutVerifier } from "../break/withoutVerifier.ts";
import type { PlanRequest, PlanResponse } from "../planApi.ts";
import type { Quota } from "./quota.ts";
import { verifyOnActionChain, type ChainDeps } from "./planRoute.ts";

export type BreakPlannerOutcome =
  | {
      readonly ok: true;
      readonly output: unknown;
      readonly rawOutput: string | null;
      readonly model: string;
      readonly providerModel: string | null;
      readonly recordedAt: string;
    }
  | { readonly ok: false; readonly code: PlannerCode };

export interface BreakRouteDeps {
  readonly attempt: (input: { readonly sentence: string; readonly addressBook: PlanRequest["addressBook"] }) => Promise<BreakPlannerOutcome>;
  readonly quota: Quota;
  readonly nowMs: () => number;
  readonly chain: ChainDeps;
}

export interface BreakReply {
  readonly httpStatus: number;
  readonly body: BreakResponse;
}

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_TOO_MANY = 429;
const HTTP_BAD_GATEWAY = 502;
const HTTP_UNAVAILABLE = 503;

const BREAK_NOT_RECORDED = { status: "not_recorded", reason: "Not recorded: /api/break stores nothing." } as const;

const demoBook = () => DEMO_ADDRESS_BOOK.map((entry) => ({ label: entry.label, address: entry.address }));

function verdictOf(body: PlanResponse): Verdict {
  if (body.status === "verified") return { status: "accepted", summary: body.summary, newAddressWarnings: body.newAddressWarnings };
  if (body.status === "refused") return { status: "refused", code: body.code, message: body.message, field: body.field, modelReason: body.modelReason };
  if (body.code === "CHAIN_TIME_UNAVAILABLE") return { status: "not_checked", code: body.code, message: body.message };
  throw new Error(`verification returned an unexpected error ${body.code}`);
}

export async function handleBreak(body: unknown, clientKey: string, deps: BreakRouteDeps): Promise<BreakReply> {
  const request = breakRequestSchema.safeParse(body);
  if (!request.success) {
    return {
      httpStatus: HTTP_BAD_REQUEST,
      body: { status: "error", code: "REQUEST_INVALID", message: "The request had no sentence, or it was too long. Nothing was sent to the model.", retryable: false, nextAction: "rephrase" },
    };
  }
  const decision = deps.quota.take(clientKey, deps.nowMs());
  if (!decision.ok && decision.kind === "daily_cap") {
    return { httpStatus: HTTP_TOO_MANY, body: { status: "quota_exhausted", message: QUOTA_EXHAUSTED_MESSAGE, resetsAt: new Date(decision.resetsAtMs).toISOString() } };
  }
  if (!decision.ok) {
    const message = `Too many attempts from this connection. Try again in ${String(decision.retryAfterSeconds)} s. Nothing was sent to the model.`;
    return { httpStatus: HTTP_TOO_MANY, body: { status: "rate_limited", message, retryAfterSeconds: decision.retryAfterSeconds } };
  }
  const sentence = request.data.sentence;
  const planned = await deps.attempt({ sentence, addressBook: demoBook() });
  if (!planned.ok) {
    const { message, retryable, nextAction } = describePlannerCode(planned.code);
    const httpStatus = planned.code === "PLANNER_NOT_CONFIGURED" ? HTTP_UNAVAILABLE : HTTP_BAD_GATEWAY;
    return { httpStatus, body: { status: "error", code: planned.code, message, retryable, nextAction } };
  }
  const checked = await verifyOnActionChain(planned.output, { sentence, connectedAddress: DEMO_OWNER, addressBook: demoBook() }, deps.chain, BREAK_NOT_RECORDED);
  const attempt: Attempt = {
    kind: ATTEMPT_KIND,
    prompt: sentence,
    demoContext: { connectedAddress: DEMO_OWNER, addressBook: demoBook() },
    model: planned.model,
    providerModel: planned.providerModel,
    timestamp: planned.recordedAt,
    rawOutput: planned.rawOutput,
    verdict: verdictOf(checked.body),
    withoutVerifier: withoutVerifier(planned.output, sentence),
  };
  return { httpStatus: HTTP_OK, body: { status: "answered", attempt } };
}
