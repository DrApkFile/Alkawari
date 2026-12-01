import type { Hex } from "viem";
import type { TxState } from "../receipts.ts";
import { formatChainTime } from "../time.ts";

export type StepState =
  | { readonly phase: "idle" }
  | { readonly phase: "signing" }
  | { readonly phase: "waiting"; readonly hash: Hex }
  | { readonly phase: "declined"; readonly message: string }
  | { readonly phase: "done"; readonly tx: TxState }
  | { readonly phase: "confirmedEarlier" };

export interface ChangeProgress {
  readonly cancel: StepState;
  readonly approve: StepState | null;
  readonly create: StepState;
  readonly startAt: bigint | null;
  readonly newRuleId: bigint | null;
}

export interface ChangeOutcome {
  readonly tone: "ok" | "bad" | "notice";
  readonly headline: string;
  readonly detail: string | null;
}

export const PARTIAL_FAILURE = "Old rule cancelled, new rule not created.";

export function confirmed(step: StepState | null): boolean {
  if (step === null) return false;
  return step.phase === "confirmedEarlier" || (step.phase === "done" && step.tx.state === "Confirmed");
}

function failureOf(step: StepState | null, what: string): string | null {
  if (step === null) return null;
  if (step.phase === "declined") return `${what}: ${step.message}`;
  if (step.phase !== "done") return null;
  if (step.tx.state === "Failed") return `${what} reverted on chain.`;
  if (step.tx.state === "UNKNOWN") return `${what} was sent but has no receipt yet (UNKNOWN). Do not send it again; read it again first.`;
  return null;
}

function cancelOutcome(cancel: StepState): ChangeOutcome | null {
  const failed = failureOf(cancel, "The cancel");
  if (failed === null) return null;
  const unknown = cancel.phase === "done" && cancel.tx.state === "UNKNOWN";
  return unknown
    ? { tone: "notice", headline: "Cancel not confirmed yet. The new rule will not be offered until it is.", detail: failed }
    : { tone: "bad", headline: "Nothing changed: the old rule still runs and no new rule was created.", detail: failed };
}

export function changeOutcome(progress: ChangeProgress): ChangeOutcome | null {
  if (!confirmed(progress.cancel)) return cancelOutcome(progress.cancel);
  const newRuleFailure = failureOf(progress.approve, "The approval") ?? failureOf(progress.create, "Creating the new rule");
  if (newRuleFailure !== null) return { tone: "bad", headline: PARTIAL_FAILURE, detail: newRuleFailure };
  if (confirmed(progress.create)) {
    if (progress.newRuleId === null) return { tone: "bad", headline: PARTIAL_FAILURE, detail: "The create transaction confirmed but carried no RuleCreated event for your wallet." };
    return { tone: "ok", headline: `Old rule cancelled and new rule ${progress.newRuleId.toString()} created.`, detail: null };
  }
  const waitingFor = progress.startAt === null ? "Sign the new rule now." : `The new rule is offered for signing after ${formatChainTime(progress.startAt)} by chain time; keep this page open or come back to it.`;
  return { tone: "notice", headline: "Old rule cancelled. The new rule is not created yet.", detail: `${waitingFor} Until it is, no rule is running.` };
}
