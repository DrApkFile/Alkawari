import type { ChangeReview as Review } from "../../lib/change/review.ts";
import type { VerifiedResponse } from "../../lib/planApi.ts";
import { formatChainTime } from "../../lib/time.ts";
import { VerifiedSummary } from "../PlanResult.tsx";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { H2, LABEL, LEDGER, MUTED, MUTED_SMALL, NOTICE, ROW, WARNING } from "../ui/styles.ts";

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
      <Panel labelledBy="diff-title">
        <h2 id="diff-title" className={H2}>What changes</h2>
        {review.changes.length === 0 ? (
          <p className={NOTICE}>The new rule would hold the same values on chain as the current one. There is nothing to change.</p>
        ) : (
          <ul className={LEDGER}>
            {review.changes.map((change) => (
              <li key={change.field}>
                <span className={LABEL}>{change.label}</span>
                <span className={MUTED}>now: {change.before}</span>
                <span>new: {change.after}</span>
              </li>
            ))}
          </ul>
        )}
        {paused && <p className={NOTICE}>The current rule is paused. The new rule starts active as soon as it is created.</p>}
        <p className={MUTED_SMALL}>Compared field by field: the current rule as read from the chain, and the new rule&rsquo;s createRule call. Fields not listed stay the same.</p>
      </Panel>
      <VerifiedSummary plan={plan} />
      {review.changes.length > 0 && (
        <Panel labelledBy="today-title">
          <h2 id="today-title" className={H2}>Today&rsquo;s limit</h2>
          {exceeds ? (
            <p className={WARNING} role="alert"><strong>{carry.message}</strong></p>
          ) : (
            <p className="my-2">Changing now keeps today&rsquo;s total within the old rule&rsquo;s daily cap.</p>
          )}
          {carry.runsMessage !== null && <p className={NOTICE}>{carry.runsMessage}</p>}
          <div className={`${ROW} my-3`}>
            {exceeds && (
              <PillButton disabled={chosen !== undefined} onClick={() => { onChoose(carry.startTomorrowAt); }}>
                Start tomorrow (UTC)
              </PillButton>
            )}
            <PillButton variant={exceeds ? "secondary" : "primary"} disabled={chosen !== undefined} onClick={() => { onChoose(null); }}>
              {exceeds ? "Change now anyway" : "Change now"}
            </PillButton>
          </div>
          {exceeds && (
            <p className={MUTED_SMALL}>
              Start tomorrow: you sign the cancel now, so nothing more goes out today. After {formatChainTime(carry.startTomorrowAt)} by chain time, this
              page asks you to sign the new rule. No server does this for you: keep the page open, or come back to this rule&rsquo;s page later.
            </p>
          )}
        </Panel>
      )}
    </>
  );
}
