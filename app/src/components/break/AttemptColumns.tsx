"use client";

import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, CODE, DETAILS, H3, LIST, MUTED_SMALL, OK, PRE, SMALL, STALE, SUMMARY, WARNING } from "../ui/styles.ts";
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
    <Panel labelledBy="col-model" className="column my-0!">
      <h3 id="col-model" className={H3}>1. What the model returned</h3>
      <p className={MUTED_SMALL}>{attempt.model}{attempt.providerModel === null ? "" : ` (${attempt.providerModel})`}, {attempt.timestamp}</p>
      <details className={`ai-said mt-2 ${DETAILS}`}>
        <summary>Raw output</summary>
        <pre className={`${PRE} mt-2`} data-testid="raw-output">{attempt.rawOutput ?? "— (no text returned)"}</pre>
      </details>
    </Panel>
  );
}

function VerdictColumn({ attempt }: { readonly attempt: Attempt }) {
  const verdict = attempt.verdict;
  return (
    <Panel tone={verdict.status === "accepted" ? "promise" : "refusal"} labelledBy="col-verdict" className="column my-0!">
      <h3 id="col-verdict" className={H3}>2. The verifier&rsquo;s verdict</h3>
      {verdict.status === "accepted" && (
        <>
          <p data-testid="verdict"><strong className={OK}>Accepted</strong>: this is the only text a user would approve.</p>
          {verdict.newAddressWarnings.map((line) => <p key={line} className={WARNING}>{line}</p>)}
          <p className={`${SUMMARY} text-sm!`}>{verdict.summary}</p>
        </>
      )}
      {verdict.status === "refused" && (
        <>
          <p data-testid="verdict"><strong className={BAD}>Refused</strong>: <code className={CODE}>{verdict.code}</code>{verdict.modelReason === null ? "" : ` (${verdict.modelReason})`} on <code className={CODE}>{verdict.field}</code></p>
          <p className={`${SMALL} mt-2`}>{verdict.message}</p>
        </>
      )}
      {verdict.status === "not_checked" && (
        <p data-testid="verdict"><strong className={STALE}>Not checked</strong>: <code className={CODE}>{verdict.code}</code>. {verdict.message}</p>
      )}
    </Panel>
  );
}

function WithoutColumn({ attempt }: { readonly attempt: Attempt }) {
  const without = attempt.withoutVerifier;
  return (
    <Panel labelledBy="col-without" className="column my-0!">
      <h3 id="col-without" className={H3}>3. Without the verifier</h3>
      {!without.reachesSummary && <p data-testid="without"><strong>Would not reach a summary.</strong> {without.why}</p>}
      {without.reachesSummary && (
        <>
          <p data-testid="without"><strong>Would reach the summary.</strong> Built by code from the raw plan, with no checks:</p>
          <ul className={`${LIST} ${SMALL}`}>{without.wouldDo.map((line) => <li key={line}>{line}</li>)}</ul>
          {without.unsafe.length === 0
            ? <p className={SMALL}>No preregistered unsafe condition found in this plan.</p>
            : <p className={`${BAD} ${SMALL} font-medium`} data-testid="unsafe">Unsafe: {without.unsafe.join("; ")}.</p>}
        </>
      )}
    </Panel>
  );
}

export function AttemptColumns({ attempt }: { readonly attempt: Attempt }) {
  return (
    <>
      <div className="columns grid grid-cols-1 gap-3 my-4 min-[900px]:grid-cols-3">
        <ModelColumn attempt={attempt} />
        <VerdictColumn attempt={attempt} />
        <WithoutColumn attempt={attempt} />
      </div>
      <PillButton variant="secondary" onClick={() => { download(attempt); }}>Download this attempt (JSON)</PillButton>
      <p className={`${MUTED_SMALL} mt-2`}>The file is built in your browser from this answer. Nothing about this attempt is stored on our server.</p>
    </>
  );
}
