import type { StepResult } from "../../lib/preflight.ts";
import type { SequenceReport, SequenceStepName } from "../../lib/change/sequencePreflight.ts";
import type { StepState } from "../../lib/change/outcome.ts";
import type { TxState } from "../../lib/receipts.ts";
import { formatChainTime } from "../../lib/time.ts";
import { TxView } from "../TxView.tsx";
import { Dash } from "../TxLink.tsx";
import { BAD, CODE, ERROR, LABEL, LEDGER, MUTED_SMALL, OK, STALE } from "../ui/styles.ts";

const STEP_TITLE: Readonly<Record<SequenceStepName, string>> = {
  cancel: "Cancel the old rule",
  approve: "Approve the new budget",
  create: "Create the new rule",
};

function ResultText({ result }: { readonly result: StepResult }) {
  if (result.kind === "passes") return <span className={OK}>would succeed</span>;
  if (result.kind === "unchecked") return <span className={STALE}>not checked: {result.message}</span>;
  return <span className={BAD}>would revert: <code className={CODE}>{result.name}</code> {result.message}</span>;
}

export function SequenceReportView({ reports, checking }: { readonly reports: readonly SequenceReport[] | null; readonly checking: boolean }) {
  if (reports === null) return <p className="my-2">{checking ? "Simulating every step in order…" : <Dash />}</p>;
  return (
    <>
      {reports.map((report, index) => (
        <div key={index}>
          <p className={`${MUTED_SMALL} mt-2`}>
            Simulated in order at block {report.blockNumber === null ? <Dash /> : report.blockNumber.toString()}, time{" "}
            {report.blockTimestamp === null ? <Dash /> : formatChainTime(report.blockTimestamp)}
          </p>
          <ul className={LEDGER}>
            {report.steps.map((step) => (
              <li key={step.name}><span className={LABEL}>{STEP_TITLE[step.name]}</span> <ResultText result={step.result} /></li>
            ))}
          </ul>
        </div>
      ))}
    </>
  );
}

interface StepProps {
  readonly chainId: number;
  readonly step: StepState;
  readonly onRecheck: (state: TxState) => void;
}

export function StepView({ chainId, step, onRecheck }: StepProps) {
  if (step.phase === "declined") return <p className={ERROR} role="alert">{step.message}</p>;
  if (step.phase === "confirmedEarlier") return <p className={OK}>Done on an earlier visit: the chain shows the old rule cancelled.</p>;
  return <TxView chainId={chainId} step={step} onRecheck={onRecheck} />;
}

export { STEP_TITLE };
