import { actionConfirmed, type ActionTarget, type RuleAction } from "../../lib/ruleActions.ts";
import type { TxState } from "../../lib/receipts.ts";
import type { StepResult } from "../../lib/preflight.ts";
import { TxLink } from "../TxLink.tsx";
import { PillButton } from "../ui/PillButton.tsx";
import { BAD, CODE, ERROR, NOTICE, OK, STALE } from "../ui/styles.ts";

interface Props {
  readonly target: ActionTarget;
  readonly action: RuleAction | null;
  readonly tx: TxState | null;
  readonly check: StepResult | null;
  readonly saved: boolean;
  readonly message: string | null;
  readonly busy: boolean;
  readonly refresh: () => Promise<void>;
}

export function RuleActionFeedback({ target, action, tx, check, saved, message, busy, refresh }: Props) {
  const confirmed = action !== null && tx !== null && actionConfirmed(action, target, tx);
  return (
    <>
      {check?.kind === "reverts" && <p className={`${BAD} mt-2`}>The action would revert: <code className={CODE}>{check.name}</code>. {check.message}</p>}
      {check?.kind === "unchecked" && <p className={`${STALE} mt-2`}>{check.message}</p>}
      {!saved && <p className={NOTICE}>{tx === null ? "This browser's transaction history could not be read. Nothing new was sent." : "This browser could not save the transaction record. Keep its transaction link before leaving this page."}</p>}
      {tx?.state === "Failed" && <p className={`${BAD} mt-2`}>The transaction reverted. Nothing changed. <TxLink chainId={target.chainId} hash={tx.hash} /></p>}
      {confirmed && tx.state === "Confirmed" && <p className={`${OK} mt-2`} role="status">{action === "pause" ? "Paused" : action === "resume" ? "Resumed" : "Cancelled"} on chain in block {tx.blockNumber.toString()}: <TxLink chainId={target.chainId} hash={tx.hash} />.</p>}
      {tx?.state === "Confirmed" && !confirmed && <p className={NOTICE}>This transaction succeeded, but its receipt does not confirm the requested rule action. Inspect it before acting again. <TxLink chainId={target.chainId} hash={tx.hash} /></p>}
      {tx?.state === "UNKNOWN" && <div className={NOTICE}><p><strong>UNKNOWN</strong>: <TxLink chainId={target.chainId} hash={tx.hash} /> was sent; no receipt yet. Do not send it again.</p><PillButton variant="secondary" disabled={busy} onClick={() => { void refresh(); }}>Read this transaction again</PillButton></div>}
      {message !== null && <p className={`${ERROR} mt-2`} role="alert">{message}</p>}
    </>
  );
}
