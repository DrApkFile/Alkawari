import type { ChangeReview as Review } from "../../lib/change/review.ts";
import type { VerifiedResponse } from "../../lib/planApi.ts";
import { formatChainTime } from "../../lib/time.ts";
import { VerifiedSummary } from "../PlanResult.tsx";

interface Props {
  readonly review: Review;
  readonly plan: VerifiedResponse;
  readonly chosen: bigint | null | undefined;
  readonly paused: boolean;
  readonly onChoose: (startAt: bigint | null) => void;
}

export function ChangeReviewView({ review, plan, chosen, paused, onChoose }: Props) {
  const carry = review.carryOver;
  const exceeds = carry.kind === "exceeds";
  return (
    <>
      <section className="panel" aria-labelledby="diff-title">
        <h2 id="diff-title">What changes</h2>
        {review.changes.length === 0 ? (
          <p className="notice">The new rule would hold the same values on chain as the current one. There is nothing to change.</p>
        ) : (
          <ul className="ledger">
            {review.changes.map((change) => (
              <li key={change.field}>
                <span className="label">{change.label}</span>
                <span className="muted">now: {change.before}</span>
                <span>new: {change.after}</span>
              </li>
            ))}
          </ul>
        )}
        {paused && <p className="notice">The current rule is paused. The new rule starts active as soon as it is created.</p>}
        <p className="muted small">Compared field by field: the current rule as read from the chain, and the new rule&rsquo;s createRule call. Fields not listed stay the same.</p>
      </section>
      <VerifiedSummary plan={plan} />
      {review.changes.length > 0 && (
        <section className="panel" aria-labelledby="today-title">
          <h2 id="today-title">Today&rsquo;s limit</h2>
          {exceeds ? (
            <p className="warning" role="alert"><strong>{carry.message}</strong></p>
          ) : (
            <p>Changing now keeps today&rsquo;s total within the old rule&rsquo;s daily cap.</p>
          )}
          {carry.runsMessage !== null && <p className="notice">{carry.runsMessage}</p>}
          <div className="row">
            {exceeds && (
              <button type="button" disabled={chosen !== undefined} onClick={() => { onChoose(carry.startTomorrowAt); }}>
                Start tomorrow (UTC)
              </button>
            )}
            <button type="button" className={exceeds ? "secondary" : ""} disabled={chosen !== undefined} onClick={() => { onChoose(null); }}>
              {exceeds ? "Change now anyway" : "Change now"}
            </button>
          </div>
          {exceeds && (
            <p className="muted small">
              Start tomorrow: you sign the cancel now, so nothing more goes out today. After {formatChainTime(carry.startTomorrowAt)} by chain time, this
              page asks you to sign the new rule. No server does this for you: keep the page open, or come back to this rule&rsquo;s page later.
            </p>
          )}
        </section>
      )}
    </>
  );
}
