import type { TxState } from "../lib/receipts.ts";
import type { Step } from "./SignFlow.tsx";
import { TxLink } from "./TxLink.tsx";
import { PillButton } from "./ui/PillButton.tsx";
import { BAD, MUTED, NOTICE, OK } from "./ui/styles.ts";

interface Props {
  readonly chainId: number;
  readonly step: Step;
  readonly onRecheck: (state: TxState) => void;
}

export function TxView({ chainId, step, onRecheck }: Props) {
  switch (step.phase) {
    case "idle":
      return null;
    case "signing":
      return <p className={MUTED}>Waiting for your wallet…</p>;
    case "waiting":
      return <p>Submitted <TxLink chainId={chainId} hash={step.hash} />, waiting for the block…</p>;
    case "done":
      if (step.tx.state === "Confirmed") return <p className={OK}>Confirmed in block {step.tx.blockNumber.toString()}: <TxLink chainId={chainId} hash={step.tx.hash} /></p>;
      if (step.tx.state === "Failed") return <p className={BAD}>Reverted in block {step.tx.blockNumber.toString()}: <TxLink chainId={chainId} hash={step.tx.hash} />. Nothing changed.</p>;
      return (
        <div className={`${NOTICE} space-y-2`}>
          <p>
            <strong>UNKNOWN</strong>: <TxLink chainId={chainId} hash={step.tx.hash} /> was sent but no receipt was found yet. Do not send it again; it may still confirm.
          </p>
          <PillButton variant="secondary" onClick={() => { onRecheck(step.tx); }}>Read this transaction again</PillButton>
        </div>
      );
  }
}
