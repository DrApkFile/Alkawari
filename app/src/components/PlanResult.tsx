import type { ReactNode } from "react";
import type { ModelRefusalReason } from "@alkawari/core";
import { tokenAmount } from "../lib/format.ts";
import { Panel } from "./ui/Panel.tsx";
import { CODE, DETAILS, H2, MUTED, MUTED_SMALL, PRE, STALE, SUMMARY, WARNING } from "./ui/styles.ts";
import type { ErrorResponse, PlannerRecordStatus, RefusedResponse, VerifiedResponse } from "../lib/planApi.ts";

const MODEL_REASON_TEXT: Readonly<Record<ModelRefusalReason, string>> = {
  UNSUPPORTED_TRIGGER: "Alkawari can only start a rule when you receive USDC or on a fixed interval.",
  UNSUPPORTED_ACTION: "Alkawari can only send a percentage, send a fixed amount, or record an alert.",
  NEEDS_SWAP: "This needs a token swap, which Alkawari does not do.",
  NEEDS_BRIDGE: "This needs moving funds between networks, which Alkawari does not do.",
  AMBIGUOUS: "A needed detail is missing or unclear, such as who gets paid or how much. Name the payee from your address book or type the full address, and state the amount.",
  NOT_AN_AUTOMATION: "The sentence does not ask for an automation.",
  OTHER: "The planner would not plan this.",
};

const NEXT_STEP: Readonly<Record<RefusedResponse["nextAction"], string>> = {
  rephrase: "Try rephrasing the sentence.",
  edit_fields: "Change the amount, limit or network in your sentence.",
  pick_recipient: "Use a name from your address book, or type the full 0x address in the sentence.",
  contact_support: "This is a problem on our side.",
  wait_and_retry: "Wait a moment and try again.",
};

function RecordNote({ record }: { readonly record: PlannerRecordStatus | null }) {
  if (record === null) return null;
  const text = record.status === "recorded" ? "This planner call was recorded on the server." : record.reason;
  return <p className={`text-[13px] mt-2 ${record.status === "record_failed" ? STALE : MUTED}`} data-testid="planner-record">{text}</p>;
}

function AiSaid({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <details className={`ai-said my-2 ${DETAILS}`}>
      <summary>What the AI said <span className="text-[12px]">(the model&rsquo;s words)</span></summary>
      <p className={`${MUTED} my-2`}>This is the model&rsquo;s own text. It is not a description of what will happen.</p>
      <pre className={PRE}>{text}</pre>
    </details>
  );
}

export function VerifiedSummary({ plan }: { readonly plan: VerifiedResponse }) {
  return (
    <Panel tone="promise" labelledBy="summary-title">
      <h2 id="summary-title" className={H2}>Checked plan: summary written by code</h2>
      <p className={MUTED_SMALL}>This text is written by Alkawari&rsquo;s code from the checked plan, not by the AI. It is what you approve.</p>
      {plan.newAddressWarnings.map((line) => (
        <p key={line} className={`${WARNING} font-bold`} role="alert">
          <strong>{line}</strong>
        </p>
      ))}
      <p className={SUMMARY}>{plan.summary}</p>
      <p className="my-2" data-testid="approval-budget">
        <span className={MUTED}>Approval budget: </span>
        <strong>{plan.approval === null ? "none (this rule moves no funds)" : tokenAmount(plan.approval.amount, plan.approval.decimals, plan.approval.symbol)}</strong>
      </p>
      <AiSaid text={plan.aiSaid} />
      <RecordNote record={plan.plannerRecord} />
    </Panel>
  );
}

export function RefusalView({ refusal, help = null }: { readonly refusal: RefusedResponse; readonly help?: ReactNode }) {
  const modelText = refusal.modelReason === null ? null : MODEL_REASON_TEXT[refusal.modelReason];
  return (
    <Panel tone="refusal" labelledBy="refusal-title">
      <h2 id="refusal-title" className={`${H2} text-red-900!`}>Not created: {refusal.modelReason ?? refusal.code}</h2>
      {modelText !== null && <p className="my-2">{modelText}</p>}
      {help}
      <p className="my-2">{refusal.message}</p>
      <p className={`${MUTED} my-2`}>{NEXT_STEP[refusal.nextAction]}</p>
      <p className={MUTED_SMALL}>
        Check: <code className={CODE}>{refusal.code}</code> on <code className={CODE}>{refusal.field}</code>
      </p>
      <AiSaid text={refusal.aiSaid} />
      <RecordNote record={refusal.plannerRecord} />
    </Panel>
  );
}

export function ErrorView({ error }: { readonly error: ErrorResponse }) {
  return (
    <Panel tone="refusal" role="alert">
      <h2 className={`${H2} text-red-900!`}>Could not plan: {error.code}</h2>
      <p className="my-2">{error.message}</p>
      {error.retryable && <p className={MUTED}>{NEXT_STEP[error.nextAction]}</p>}
      <RecordNote record={error.plannerRecord} />
    </Panel>
  );
}
