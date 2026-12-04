import type { Turn } from "../../lib/thread.ts";
import { PillButton } from "../ui/PillButton.tsx";
import { CODE, MUTED_SMALL } from "../ui/styles.ts";

const CARD = "my-3 rounded-[1.5rem] bg-white/30 backdrop-blur-xl px-4 py-3";

export function EarlierTurn({ turn, onReplan, planning }: { readonly turn: Turn; readonly onReplan: (sentence: string) => void; readonly planning: boolean }) {
  const { outcome } = turn;
  const again = <PillButton variant="secondary" disabled={planning} onClick={() => { onReplan(turn.sentence); }}>Plan it again</PillButton>;
  if (outcome.kind === "pending") return null;
  if (outcome.kind === "failed") return <div className={`${CARD} refusal-earlier ring-1 ring-red-700/25`}><p className="text-red-900">{outcome.message}</p></div>;
  const response = outcome.response;
  if (response.status === "verified") {
    return (
      <div className={`${CARD} ring-1 ring-emerald-700/25`}>
        <p className={MUTED_SMALL}>Checked plan: summary written by code{turn.restored ? ", restored from this browser" : ", earlier in this thread"}. Not signable here: plan it again for a fresh pre-flight.</p>
        <p className="earlier-summary whitespace-pre-wrap wrap-anywhere my-2 line-clamp-4">{response.summary}</p>
        {again}
      </div>
    );
  }
  return (
    <div className={`${CARD} ring-1 ring-red-700/25`}>
      <p className="text-red-900">{response.status === "refused" ? "Not created" : "Could not plan"}: <code className={CODE}>{response.status === "refused" ? response.modelReason ?? response.code : response.code}</code></p>
      <p className={`${MUTED_SMALL} my-1`}>{response.message}</p>
    </div>
  );
}
