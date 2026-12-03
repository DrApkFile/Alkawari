import type { TimelineRow } from "../../lib/status/mapStatus.ts";
import { Raw } from "../common/Raw.tsx";
import { Dash, shortHash, TxLink } from "../TxLink.tsx";

export function Timeline({ title, rows }: { readonly title: string; readonly rows: readonly TimelineRow[] | null }) {
  return (
    <section className="panel" aria-label={title}>
      <h2>{title}</h2>
      {rows === null ? (
        <p><Dash /></p>
      ) : rows.length === 0 ? (
        <p className="muted">No events in the blocks read.</p>
      ) : (
        <ul className="ledger">
          {[...rows].reverse().map((row) => (
            <li key={row.key}>
              <span className="label">{row.title}</span>
              {row.detail !== null && <span className="muted">{row.detail}</span>}
              <Raw text={row.raw} />
              <span className="small">block {row.blockNumber.toString()}</span>
              <TxLink chainId={row.chainId} hash={row.txHash} />
              {row.triggerKey !== null && <span className="small muted" title={row.triggerKey}>trigger {shortHash(row.triggerKey)}</span>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
