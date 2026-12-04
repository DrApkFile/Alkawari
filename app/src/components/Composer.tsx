"use client";

import { useCallback, useEffect, useState } from "react";
import type { AddressBookEntry } from "@alkawari/core";
import { browserStore, loadBook, saveBook, type LoadResult } from "../lib/addressBook.ts";
import { MAX_SENTENCE_CHARS, requestPlan, type PlanResponse } from "../lib/planApi.ts";
import { DEMO_ADDRESS_BOOK } from "../lib/break/demo.ts";
import { EXAMPLE_SENTENCES } from "../lib/exampleSentences.ts";
import { sentenceGaps } from "../lib/sentenceGaps.ts";
import { AmbiguousHelp } from "./AmbiguousHelp.tsx";
import { PREVIEW_OWNER } from "../lib/preview.ts";
import { AddressBookEditor } from "./AddressBookEditor.tsx";
import { DemoContacts } from "./DemoContacts.tsx";
import { PreviewNotice } from "./PreviewNotice.tsx";
import { ErrorView, RefusalView, VerifiedSummary } from "./PlanResult.tsx";
import { Preflight } from "./Preflight.tsx";
import { SignFlow } from "./SignFlow.tsx";
import { Panel } from "./ui/Panel.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { ADDRESS, CHIP, CHIPS, H2, MUTED, MUTED_SMALL, TEXTAREA } from "./ui/styles.ts";
import { useWallet } from "./useWallet.ts";
import { WalletBar } from "./WalletBar.tsx";

type Draft =
  | { readonly phase: "typing" }
  | { readonly phase: "planning" }
  | { readonly phase: "answered"; readonly response: PlanResponse; readonly sentence: string }
  | { readonly phase: "failed"; readonly message: string };

export function Composer() {
  const wallet = useWallet();
  const [book, setBook] = useState<readonly AddressBookEntry[]>([]);
  const [loadProblem, setLoadProblem] = useState<Extract<LoadResult, { ok: false }>["problem"] | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft>({ phase: "typing" });
  const [preflightPassed, setPreflightPassed] = useState(false);
  const [demo, setDemo] = useState(false);
  const onReport = useCallback((passes: boolean) => { setPreflightPassed(passes); }, []);

  useEffect(() => {
    const loaded = loadBook(browserStore());
    if (loaded.ok) setBook(loaded.book);
    else setLoadProblem(loaded.problem);
    setDemo(!loaded.ok || loaded.book.length === 0);
  }, []);

  function changeBook(next: readonly AddressBookEntry[]) {
    setBook(next);
    setSaveFailed(!saveBook(browserStore(), next));
  }

  const owner = wallet.account ?? PREVIEW_OWNER;
  const activeBook: readonly AddressBookEntry[] = demo ? DEMO_ADDRESS_BOOK : book;

  async function plan(text: string) {
    setDraft({ phase: "planning" });
    setPreflightPassed(false);
    const result = await requestPlan({ sentence: text, connectedAddress: owner, addressBook: [...activeBook] }, fetch);
    setDraft(result.ok ? { phase: "answered", response: result.response, sentence: text } : { phase: "failed", message: result.message });
  }

  function pick(text: string) {
    setSentence(text);
    void plan(text);
  }

  const response = draft.phase === "answered" ? draft.response : null;
  const canPlan = sentence.trim().length > 0 && draft.phase !== "planning";
  const previewing = response?.status === "verified" && response.owner === PREVIEW_OWNER;

  return (
    <>
      <WalletBar wallet={wallet} />
      <DemoContacts on={demo} onToggle={setDemo} />
      {!demo && <AddressBookEditor book={book} loadProblem={loadProblem} saveFailed={saveFailed} onChange={changeBook} />}
      <Panel labelledBy="write-title">
        <h2 id="write-title" className={H2}>Write the promise</h2>
        <label htmlFor="sentence" className={MUTED}>One sentence that names the token, the network, who gets paid and how much. Examples:</label>
        <div className={CHIPS} data-testid="examples">
          {EXAMPLE_SENTENCES.map((text) => (
            <button key={text} type="button" className={CHIP} onClick={() => { setSentence(text); setDraft({ phase: "typing" }); }}>{text}</button>
          ))}
        </div>
        <textarea
          id="sentence"
          value={sentence}
          maxLength={MAX_SENTENCE_CHARS}
          rows={3}
          className={TEXTAREA}
          onChange={(event) => {
            setSentence(event.target.value);
            if (draft.phase !== "planning") setDraft({ phase: "typing" });
          }}
        />
        <PillButton disabled={!canPlan} onClick={() => { void plan(sentence); }}>
          {draft.phase === "planning" ? "Planning…" : "Plan it"}
        </PillButton>
        {wallet.account === null && (
          <p className={`${MUTED_SMALL} mt-3`}>No wallet connected: the plan is checked for the DEMO preview wallet <code className={ADDRESS}>{PREVIEW_OWNER}</code>. Connect a wallet to plan for yours and sign.</p>
        )}
      </Panel>
      {draft.phase === "failed" && <Panel tone="refusal" role="alert"><p>{draft.message}</p></Panel>}
      {response?.status === "refused" && draft.phase === "answered" && (
        <RefusalView refusal={response} help={response.modelReason === "AMBIGUOUS" ? <AmbiguousHelp gaps={sentenceGaps(draft.sentence, activeBook)} onPick={pick} /> : null} />
      )}
      {response?.status === "error" && <ErrorView error={response} />}
      {response?.status === "verified" && (
        <>
          {previewing && <PreviewNotice chainId={response.actionChainId} chainName={response.actionChainName} />}
          <VerifiedSummary plan={response} />
          <Preflight plan={response} onReport={onReport} />
          <SignFlow plan={response} provider={wallet.provider} account={wallet.account} preflightPassed={preflightPassed} />
        </>
      )}
    </>
  );
}
