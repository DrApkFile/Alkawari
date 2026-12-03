import type { StatusReport } from "../../lib/server/status/types.ts";
import { Raw } from "../common/Raw.tsx";

const LEVEL_TEXT = { green: "OK", amber: "Warning", red: "Problem" } as const;

export function StatusView({ report }: { readonly report: StatusReport }) {
  return (
    <>
      <p className={`level level-${report.overall}`} data-testid="overall">Overall: {LEVEL_TEXT[report.overall]}</p>
      <p className="muted small">Checked {report.checkedAt} (cached up to 30 s). Every value below was read just now from Groq or a public RPC; nothing is stored.</p>
      <ul className="ledger" data-testid="checks">
        {report.checks.map((check) => (
          <li key={check.id} className="status-row" data-level={check.level} data-check={check.id}>
            <span className="label">{check.title}</span>
            <span className={`level level-${check.level}`}>{LEVEL_TEXT[check.level]}</span>
            <span>{check.value}<Raw text={check.raw} /></span>
            <span className="small muted">{check.reason}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
