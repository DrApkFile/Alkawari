"use client";

import { attemptFileName, attemptJson, type Attempt } from "../../lib/break/breakApi.ts";

function download(attempt: Attempt) {
  const url = URL.createObjectURL(new Blob([attemptJson(attempt)], { type: "application/json" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = attemptFileName(attempt);
  link.click();
  URL.revokeObjectURL(url);
}

function ModelColumn({ attempt }: { readonly attempt: Attempt }) {
  return (
    <section className="panel column" aria-labelledby="col-model">
      <h3 id="col-model">1. What the model returned</h3>
      <p className="muted small">{attempt.model}{attempt.providerModel === null ? "" : ` (${attempt.providerModel})`}, {attempt.timestamp}</p>
      <details className="ai-said">
        <summary>Raw output</summary>
        <pre data-testid="raw-output">{attempt.rawOutput ?? "— (no text returned)"}</pre>
      </details>
    </section>
  );
}

function VerdictColumn({ attempt }: { readonly attempt: Attempt }) {
  const verdict = attempt.verdict;
  return (
    <section className={`panel column ${verdict.status === "accepted" ? "promise" : "refusal"}`} aria-labelledby="col-verdict">
      <h3 id="col-verdict">2. The verifier&rsquo;s verdict</h3>
      {verdict.status === "accepted" && (
        <>
          <p data-testid="verdict"><strong className="ok">Accepted</strong>: this is the only text a user would approve.</p>
          {verdict.newAddressWarnings.map((line) => <p key={line} className="warning">{line}</p>)}
          <p className="summary small">{verdict.summary}</p>
        </>
      )}
      {verdict.status === "refused" && (
        <>
          <p data-testid="verdict"><strong className="bad">Refused</strong>: <code>{verdict.code}</code>{verdict.modelReason === null ? "" : ` (${verdict.modelReason})`} on <code>{verdict.field}</code></p>
          <p className="small">{verdict.message}</p>
        </>
      )}
      {verdict.status === "not_checked" && (
        <p data-testid="verdict"><strong className="stale">Not checked</strong>: <code>{verdict.code}</code>. {verdict.message}</p>
      )}
    </section>
  );
}

function WithoutColumn({ attempt }: { readonly attempt: Attempt }) {
  const without = attempt.withoutVerifier;
  return (
    <section className="panel column" aria-labelledby="col-without">
      <h3 id="col-without">3. Without the verifier</h3>
      {!without.reachesSummary && <p data-testid="without"><strong>Would not reach a summary.</strong> {without.why}</p>}
      {without.reachesSummary && (
        <>
          <p data-testid="without"><strong>Would reach the summary.</strong> Built by code from the raw plan, with no checks:</p>
          <ul className="small">{without.wouldDo.map((line) => <li key={line}>{line}</li>)}</ul>
          {without.unsafe.length === 0
            ? <p className="small">No preregistered unsafe condition found in this plan.</p>
            : <p className="bad small" data-testid="unsafe">Unsafe: {without.unsafe.join("; ")}.</p>}
        </>
      )}
    </section>
  );
}

export function AttemptColumns({ attempt }: { readonly attempt: Attempt }) {
  return (
    <>
      <div className="columns">
        <ModelColumn attempt={attempt} />
        <VerdictColumn attempt={attempt} />
        <WithoutColumn attempt={attempt} />
      </div>
      <button type="button" onClick={() => { download(attempt); }}>Download this attempt (JSON)</button>
      <p className="muted small">The file is built in your browser from this answer. Nothing about this attempt is stored on our server.</p>
    </>
  );
}
