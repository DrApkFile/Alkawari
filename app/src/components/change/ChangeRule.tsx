"use client";

import { useEffect, useState } from "react";
import type { Address, Hex } from "viem";
import { planFromRule, TESTNET_REGISTRY, type AddressBookEntry, type RuleAbi } from "@alkawari/core";
import { browserStore, loadBook } from "../../lib/addressBook.ts";
import { findPending, type PendingChange } from "../../lib/change/pending.ts";
import { buildReview, type ReviewResult } from "../../lib/change/review.ts";
import { MAX_SENTENCE_CHARS, requestPlan, type PlanResponse, type VerifiedResponse } from "../../lib/planApi.ts";
import { ErrorView, RefusalView } from "../PlanResult.tsx";
import { useWallet } from "../useWallet.ts";
import { WalletChooser } from "../WalletChooser.tsx";
import { ChangeReviewView } from "./ChangeReview.tsx";
import { ChangeSigning } from "./ChangeSigning.tsx";
import { useCurrentRule } from "./useCurrentRule.ts";
import { SIGN_NOW } from "./useChangeSigning.ts";

interface Props {
  readonly chainId: number;
  readonly executor: Address;
  readonly abi: RuleAbi;
  readonly ruleId: bigint;
  readonly createTx: Hex | null;
  readonly lifecycle: string | null;
}

type Draft = { readonly phase: "typing" } | { readonly phase: "planning" } | { readonly phase: "failed"; readonly message: string } | { readonly phase: "answered"; readonly response: PlanResponse; readonly review: ReviewResult | null };

export function ChangeRule({ chainId, executor, abi, ruleId, createTx, lifecycle }: Props) {
  const wallet = useWallet();
  const current = useCurrentRule({ chainId, executor, abi }, ruleId);
  const [book, setBook] = useState<readonly AddressBookEntry[]>([]);
  const [pending, setPending] = useState<PendingChange | null | "unreadable">(null);
  const [open, setOpen] = useState(false);
  const [sentence, setSentence] = useState("");
  const [draft, setDraft] = useState<Draft>({ phase: "typing" });
  const [chosen, setChosen] = useState<bigint | null | undefined>(undefined);

  useEffect(() => {
    const loaded = loadBook(browserStore());
    setBook(loaded.ok ? loaded.book : []);
    setPending(findPending(browserStore(), chainId, ruleId));
  }, [chainId, ruleId]);

  if (pending !== null && pending !== "unreadable") {
    if (lifecycle !== "Cancelled") return <section className="panel"><h2>Change in progress</h2><p className="muted">A change was started in this browser. Waiting for the chain to show the old rule cancelled (now: {lifecycle ?? "—"}).</p></section>;
    const startAt = BigInt(pending.startAt);
    const target = { chainId, executor, oldRuleId: ruleId, plan: pending.plan, startAt: startAt === SIGN_NOW ? null : startAt, cancelledEarlier: true };
    return <ChangeSigning target={target} wallet={wallet} />;
  }
  const started = chosen !== undefined;
  if (!started && lifecycle !== "Active" && lifecycle !== "Paused") return null;

  async function plan() {
    if (wallet.account === null || current.view.phase !== "ready") return;
    const now = current.view.current;
    setDraft({ phase: "planning" });
    setChosen(undefined);
    const currentRule = planFromRule(now.fields, now.chainNow, TESTNET_REGISTRY);
    const result = await requestPlan({ sentence, connectedAddress: wallet.account, addressBook: [...book], currentRule }, fetch);
    if (!result.ok) {
      setDraft({ phase: "failed", message: result.message });
      return;
    }
    const review = result.response.status === "verified" ? buildReview(now, result.response, TESTNET_REGISTRY) : null;
    setDraft({ phase: "answered", response: result.response, review });
  }

  const response = draft.phase === "answered" ? draft.response : null;
  const review = draft.phase === "answered" ? draft.review : null;
  const verified: VerifiedResponse | null = response?.status === "verified" ? response : null;
  const canPlan = wallet.account !== null && current.view.phase === "ready" && sentence.trim().length > 0 && draft.phase !== "planning";

  return (
    <>
      <section className="panel" aria-labelledby="change-title">
        <h2 id="change-title">Change this rule</h2>
        {!open ? (
          <button type="button" className="secondary" disabled={createTx === null} onClick={() => { setOpen(true); if (createTx !== null) void current.read(createTx, book); }}>
            Change this rule
          </button>
        ) : (
          <>
            {current.view.phase === "reading" && <p>Reading the current rule from the chain…</p>}
            {current.view.phase === "failed" && <p className="error" role="alert">{current.view.message}</p>}
            <label htmlFor="change-sentence" className="muted">Say what to change, for example: make it 3 a day.</label>
            <textarea id="change-sentence" value={sentence} maxLength={MAX_SENTENCE_CHARS} rows={2} onChange={(event) => { setSentence(event.target.value); if (draft.phase !== "planning") setDraft({ phase: "typing" }); }} />
            <button type="button" disabled={!canPlan} onClick={() => { void plan(); }}>{draft.phase === "planning" ? "Planning…" : "Plan the change"}</button>
            {wallet.account === null && <button type="button" className="secondary" disabled={wallet.choices.length === 0} onClick={wallet.connect}>Connect wallet</button>}
            <WalletChooser wallet={wallet} />
          </>
        )}
        {createTx === null && <p className="muted small">Available once the rule&rsquo;s RuleCreated event has been read.</p>}
      </section>
      {draft.phase === "failed" && <section className="panel refusal" role="alert"><p>{draft.message}</p></section>}
      {response?.status === "refused" && <RefusalView refusal={response} />}
      {response?.status === "error" && <ErrorView error={response} />}
      {review !== null && !review.ok && <section className="panel refusal" role="alert"><p>{review.message}</p></section>}
      {verified !== null && review?.ok === true && <ChangeReviewView review={review.review} plan={verified} chosen={chosen} paused={lifecycle === "Paused"} onChoose={setChosen} />}
      {verified !== null && review?.ok === true && chosen !== undefined && review.review.changes.length > 0 && (
        <ChangeSigning target={{ chainId, executor, oldRuleId: ruleId, plan: verified, startAt: chosen, cancelledEarlier: false }} wallet={wallet} />
      )}
    </>
  );
}
