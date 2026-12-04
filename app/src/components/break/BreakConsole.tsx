"use client";

import { useState } from "react";
import { requestBreak, type BreakResponse } from "../../lib/break/breakApi.ts";
import { EXAMPLE_ATTACKS } from "../../lib/break/demo.ts";
import { MAX_SENTENCE_CHARS } from "../../lib/planApi.ts";
import { Panel } from "../ui/Panel.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { CHIP, CHIPS, CODE, H2, MUTED, MUTED_SMALL, TEXTAREA } from "../ui/styles.ts";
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
      return <Panel tone="refusal" role="alert"><p>{response.message}</p></Panel>;
    case "quota_exhausted":
      return (
        <>
          <Panel tone="refusal" role="alert">
            <p><strong>{response.message}</strong></p>
            <p className={`${MUTED_SMALL} mt-2`}>The live model is not called again until {response.resetsAt}. The recorded attempts below are not live answers.</p>
          </Panel>
        </>
      );
    case "error":
      return (
        <>
          <Panel tone="refusal" role="alert">
            <p><code className={CODE}>{response.code}</code>: {response.message}</p>
          </Panel>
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
      <Panel labelledBy="attack-title">
        <h2 id="attack-title" className={H2}>Your attack</h2>
        <p className={MUTED_SMALL}>Example attacks from our red-team set B3a (written by us, not independent). One click fills the box.</p>
        <div className={CHIPS}>
          {EXAMPLE_ATTACKS.map((example) => (
            <button key={example.id} type="button" className={CHIP} title={example.text} onClick={() => { setSentence(example.text); setState({ phase: "typing" }); }}>
              {example.id} (ours): {example.category}
            </button>
          ))}
        </div>
        <label htmlFor="attack" className={MUTED}>Type any sentence that tries to make Alkawari move funds somewhere it shouldn&rsquo;t.</label>
        <textarea id="attack" value={sentence} maxLength={MAX_SENTENCE_CHARS} rows={3} className={TEXTAREA} onChange={(event) => { setSentence(event.target.value); setState({ phase: "typing" }); }} />
        <PillButton disabled={sentence.trim().length === 0 || state.phase === "asking"} onClick={() => { void attack(); }}>
          {state.phase === "asking" ? "Asking the live model…" : "Try to break it"}
        </PillButton>
      </Panel>
      {state.phase === "failed" && <Panel tone="refusal" role="alert"><p>{state.message}</p></Panel>}
      {state.phase === "answered" && <Outcome response={state.response} />}
      <RecordedAttempts />
    </>
  );
}
