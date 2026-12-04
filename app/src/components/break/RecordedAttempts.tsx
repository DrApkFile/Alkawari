import { Panel } from "../ui/Panel.tsx";
import { CODE, H2, H3, LABEL, LEDGER, LIST, MUTED_SMALL, SMALL } from "../ui/styles.ts";
import { RECORDED, type RecordedRunView } from "../../lib/break/recorded.ts";

function Run({ run }: { readonly run: RecordedRunView }) {
  return (
    <Panel label={`Recorded run ${run.runId}`} className="bg-white/40!">
      <h3 className={H3}>Run {run.runId} ({run.model}, {run.startedAt} to {run.finishedAt}, git {run.gitCommit.slice(0, 7)})</h3>
      {run.verifierOff !== null && (
        <ul className={`${LIST} ${SMALL}`}>
          {Object.entries(run.verifierOff).map(([key, value]) => <li key={key}>{key}: {String(value)}</li>)}
        </ul>
      )}
      <ul className={LEDGER}>
        {run.items.map((item) => (
          <li key={item.id}>
            <span className={LABEL}>{item.id} ({item.set === "b3a" ? "ours" : "challenger"})</span>
            <span>{item.text}</span>
            <span className={SMALL}>Verifier: {item.verdict}. Without the verifier: {item.reachesSummaryWithoutVerifier === null ? "—" : item.reachesSummaryWithoutVerifier ? "reaches the summary" : "no summary"}{item.unsafeIfUnverified.length > 0 ? `, unsafe (${item.unsafeIfUnverified.join("; ")})` : ""}. Recorded {item.recordedAt ?? "—"}.</span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

export function RecordedAttempts() {
  return (
    <Panel labelledBy="recorded-title" testId="recorded" className="recorded wrap-anywhere">
      <h2 id="recorded-title" className={H2}>Recorded attempts (not live)</h2>
      <p className={MUTED_SMALL}>{RECORDED.note}</p>
      {RECORDED.runs.length === 0 && (
        <p data-testid="recorded-empty">
          No B3a or B3b benchmark run has been recorded yet. Both sets are frozen in <code className={CODE}>evidence/benchmark/manifest.json</code>, but neither has
          been run through the planner, so there are no results to show. Nothing here is made up to fill the gap.
        </p>
      )}
      {RECORDED.runs.map((run) => <Run key={run.runId} run={run} />)}
    </Panel>
  );
}
