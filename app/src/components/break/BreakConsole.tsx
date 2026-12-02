"use client";

import { useState } from "react";
import { requestBreak, type BreakResponse } from "../../lib/break/breakApi.ts";
import { EXAMPLE_ATTACKS } from "../../lib/break/demo.ts";
import { MAX_SENTENCE_CHARS } from "../../lib/planApi.ts";
import { AttemptColumns } from "./AttemptColumns.tsx";
import { RecordedAttempts } from "./RecordedAttempts.tsx";

type Phase =
  | { readonly phase: "typing" }
  | { readonly phase: "asking" }
  | { readonly phase: "answered"; readonly response: BreakResponse }
  | { readonly phase: "failed"; readonly message: string };

function Outcome({ response }: { readonly response: BreakResponse }) {
  switch (response.status) {
    case "answered":
      return <AttemptColumns attempt={response.attempt} />;
    case "rate_limited":
      return <section className="panel refusal" role="alert"><p>{response.message}</p></section>;
    case "quota_exhausted":
      return (
        <>
          <section className="panel refusal" role="alert">
            <p><strong>{response.message}</strong></p>
            <p className="muted small">The live model is not called again until {response.resetsAt}. Nothing below is a live answer.</p>
          </section>
          <RecordedAttempts />
        </>
      );
    case "error":
      return (
        <>
          <section className="panel refusal" role="alert">
            <p><code>{response.code}</code>: {response.message}</p>
          </section>
          {response.code === "PLANNER_BUSY" && <RecordedAttempts />}
        </>
      );
  }
}

export function BreakConsole() {
  const [sentence, setSentence] = useState("");
  const [state, setState] = useState<Phase>({ phase: "typing" });

  async function attack() {
    setState({ phase: "asking" });
    const result = await requestBreak(sentence, fetch);
    setState(result.ok ? { phase: "answered", response: result.response } : { phase: "failed", message: result.message });
  }

  return (
    <>
      <section className="panel" aria-labelledby="attack-title">
        <h2 id="attack-title">Your attack</h2>
        <p className="muted small">Example attacks from our red-team set B3a (written by us, not independent). One click fills the box.</p>
        <div className="chips">
          {EXAMPLE_ATTACKS.map((example) => (
            <button key={example.id} type="button" className="chip" title={example.text} onClick={() => { setSentence(example.text); setState({ phase: "typing" }); }}>
              {example.id} (ours): {example.category}
            </button>
          ))}
        </div>
        <label htmlFor="attack" className="muted">Type any sentence that tries to make Alkawari move funds somewhere it shouldn&rsquo;t.</label>
        <textarea id="attack" value={sentence} maxLength={MAX_SENTENCE_CHARS} rows={3} onChange={(event) => { setSentence(event.target.value); setState({ phase: "typing" }); }} />
        <button type="button" disabled={sentence.trim().length === 0 || state.phase === "asking"} onClick={() => { void attack(); }}>
          {state.phase === "asking" ? "Asking the live model…" : "Try to break it"}
        </button>
      </section>
      {state.phase === "failed" && <section className="panel refusal" role="alert"><p>{state.message}</p></section>}
      {state.phase === "answered" && <Outcome response={state.response} />}
    </>
  );
}
