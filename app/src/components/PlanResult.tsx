import type { ReactNode } from "react";
import type { ModelRefusalReason } from "@alkawari/core";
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
  return <p className={`small ${record.status === "record_failed" ? "stale" : "muted"}`} data-testid="planner-record">{text}</p>;
}

function AiSaid({ text }: { readonly text: string | null }) {
  if (text === null) return null;
  return (
    <details className="ai-said">
      <summary>What the AI said</summary>
      <p className="muted">This is the model&rsquo;s own text. It is not a description of what will happen.</p>
      <pre>{text}</pre>
    </details>
  );
}

export function VerifiedSummary({ plan }: { readonly plan: VerifiedResponse }) {
  return (
    <section className="panel promise" aria-labelledby="summary-title">
      <h2 id="summary-title">What you are promising</h2>
      {plan.newAddressWarnings.map((line) => (
        <p key={line} className="warning" role="alert">
          <strong>{line}</strong>
        </p>
      ))}
      <p className="summary">{plan.summary}</p>
      <p className="muted small">This text is written by Alkawari&rsquo;s code from the checked plan, not by the AI.</p>
      <AiSaid text={plan.aiSaid} />
      <RecordNote record={plan.plannerRecord} />
    </section>
  );
}

export function RefusalView({ refusal, help = null }: { readonly refusal: RefusedResponse; readonly help?: ReactNode }) {
  const modelText = refusal.modelReason === null ? null : MODEL_REASON_TEXT[refusal.modelReason];
  return (
    <section className="panel refusal" aria-labelledby="refusal-title">
      <h2 id="refusal-title">Not created: {refusal.modelReason ?? refusal.code}</h2>
      {modelText !== null && <p>{modelText}</p>}
      {help}
      <p>{refusal.message}</p>
      <p className="muted">{NEXT_STEP[refusal.nextAction]}</p>
      <p className="muted small">
        Check: <code>{refusal.code}</code> on <code>{refusal.field}</code>
      </p>
      <AiSaid text={refusal.aiSaid} />
      <RecordNote record={refusal.plannerRecord} />
    </section>
  );
}

export function ErrorView({ error }: { readonly error: ErrorResponse }) {
  return (
    <section className="panel refusal" role="alert">
      <h2>Could not plan: {error.code}</h2>
      <p>{error.message}</p>
      {error.retryable && <p className="muted">{NEXT_STEP[error.nextAction]}</p>}
      <RecordNote record={error.plannerRecord} />
    </section>
  );
}
