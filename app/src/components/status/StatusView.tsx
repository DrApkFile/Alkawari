import type { StatusReport } from "../../lib/server/status/types.ts";
import { Raw } from "../common/Raw.tsx";
import { LABEL, LEDGER, LEVEL, LEVELS, MUTED_SMALL } from "../ui/styles.ts";

const LEVEL_TEXT = { green: "OK", amber: "Warning", red: "Problem" } as const;

export function StatusView({ report }: { readonly report: StatusReport }) {
  return (
    <>
      <p className={`${LEVEL} ${LEVELS[report.overall]} text-[14px]! px-4! py-1.5!`} data-testid="overall">Overall: {LEVEL_TEXT[report.overall]}</p>
      <p className={`${MUTED_SMALL} my-3`}>Checked {report.checkedAt} (cached up to 30 s). Every value below was read just now from Groq or a public RPC; nothing is stored.</p>
      <ul className={LEDGER} data-testid="checks">
        {report.checks.map((check) => (
          <li key={check.id} className="grid! gap-1!" data-level={check.level} data-check={check.id}>
            <span className={LABEL}>{check.title}</span>
            <span className={`${LEVEL} ${LEVELS[check.level]}`}>{LEVEL_TEXT[check.level]}</span>
            <span>{check.value}<Raw text={check.raw} /></span>
            <span className={MUTED_SMALL}>{check.reason}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
