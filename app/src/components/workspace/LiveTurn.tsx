"use client";

import { useCallback, useState } from "react";
import type { AddressBookEntry } from "@alkawari/core";
import type { Turn } from "../../lib/thread.ts";
import { PREVIEW_OWNER } from "../../lib/preview.ts";
import { sentenceGaps } from "../../lib/sentenceGaps.ts";
import { AmbiguousHelp } from "../AmbiguousHelp.tsx";
import { ErrorView, RefusalView, VerifiedSummary } from "../PlanResult.tsx";
import { Preflight } from "../Preflight.tsx";
import { PreviewNotice } from "../PreviewNotice.tsx";
import { SignFlow } from "../SignFlow.tsx";
import { Panel } from "../ui/Panel.tsx";
import { MUTED, MUTED_SMALL } from "../ui/styles.ts";
import { useWallet } from "../useWallet.ts";
import { ExampleChips } from "./ExampleChips.tsx";

interface Props {
  readonly turn: Turn;
  readonly book: readonly AddressBookEntry[];
  readonly onPick: (sentence: string) => void;
}

function OtherExamples({ onPick }: { readonly onPick: (sentence: string) => void }) {
  return (
    <div className="gaps my-3">
      <p className={MUTED_SMALL}>Verified examples. Pick one to plan it; you still review the summary before anything is signed.</p>
      <ExampleChips onPick={onPick} />
    </div>
  );
}

export function LiveTurn({ turn, book, onPick }: Props) {
  const wallet = useWallet();
  const [preflightPassed, setPreflightPassed] = useState(false);
  const onReport = useCallback((passes: boolean) => { setPreflightPassed(passes); }, []);
  const { outcome } = turn;

  if (outcome.kind === "pending") return <Panel role="status"><p className={MUTED}>Planning… the model drafts, then Alkawari&rsquo;s code checks the plan.</p></Panel>;
  if (outcome.kind === "failed") return <Panel tone="refusal" role="alert"><p>{outcome.message}</p></Panel>;
  const response = outcome.response;
  if (response.status === "error") return <ErrorView error={response} />;
  if (response.status === "refused") {
    const help = response.modelReason === "AMBIGUOUS" ? <AmbiguousHelp gaps={sentenceGaps(turn.sentence, book)} onPick={onPick} /> : <OtherExamples onPick={onPick} />;
    return <RefusalView refusal={response} help={help} />;
  }
  const previewing = response.owner === PREVIEW_OWNER;
  return (
    <>
      <VerifiedSummary plan={response} />
      {previewing && <PreviewNotice chainId={response.actionChainId} chainName={response.actionChainName} />}
      <Preflight plan={response} onReport={onReport} />
      <SignFlow plan={response} provider={wallet.provider} account={wallet.account} preflightPassed={preflightPassed} />
    </>
  );
}
