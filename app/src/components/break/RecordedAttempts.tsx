import { RECORDED, type RecordedRunView } from "../../lib/break/recorded.ts";

function Run({ run }: { readonly run: RecordedRunView }) {
  return (
    <section className="panel" aria-label={`Recorded run ${run.runId}`}>
      <h3>Run {run.runId} ({run.model}, {run.startedAt} to {run.finishedAt}, git {run.gitCommit.slice(0, 7)})</h3>
      {run.verifierOff !== null && (
        <ul className="small">
          {Object.entries(run.verifierOff).map(([key, value]) => <li key={key}>{key}: {String(value)}</li>)}
        </ul>
      )}
      <ul className="ledger">
        {run.items.map((item) => (
          <li key={item.id}>
            <span className="label">{item.id} ({item.set === "b3a" ? "ours" : "challenger"})</span>
            <span>{item.text}</span>
            <span className="small">Verifier: {item.verdict}. Without the verifier: {item.reachesSummaryWithoutVerifier === null ? "—" : item.reachesSummaryWithoutVerifier ? "reaches the summary" : "no summary"}{item.unsafeIfUnverified.length > 0 ? `, unsafe (${item.unsafeIfUnverified.join("; ")})` : ""}. Recorded {item.recordedAt ?? "—"}.</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RecordedAttempts() {
  return (
    <section className="panel recorded" aria-labelledby="recorded-title" data-testid="recorded">
      <h2 id="recorded-title">Recorded attempts (not live)</h2>
      <p className="muted small">{RECORDED.note}</p>
      {RECORDED.runs.length === 0 && (
        <p data-testid="recorded-empty">
          No B3a or B3b benchmark run has been recorded yet. Both sets are frozen in <code>evidence/benchmark/manifest.json</code>, but neither has
          been run through the planner, so there are no results to show. Nothing here is made up to fill the gap.
        </p>
      )}
      {RECORDED.runs.map((run) => <Run key={run.runId} run={run} />)}
    </section>
  );
}
