import type { TimelineRow } from "../../lib/status/mapStatus.ts";
import { Raw } from "../common/Raw.tsx";
import { Dash, shortHash, TxLink } from "../TxLink.tsx";
import { Panel } from "../ui/Panel.tsx";
import { H2, LABEL, LEDGER, MUTED, MUTED_SMALL, SMALL } from "../ui/styles.ts";

export function Timeline({ title, rows }: { readonly title: string; readonly rows: readonly TimelineRow[] | null }) {
  return (
    <Panel label={title}>
      <h2 className={H2}>{title}</h2>
      {rows === null ? (
        <p><Dash /></p>
      ) : rows.length === 0 ? (
        <p className={MUTED}>No events in the blocks read.</p>
      ) : (
        <ul className={LEDGER}>
          {[...rows].reverse().map((row) => (
            <li key={row.key}>
              <span className={LABEL}>{row.title}</span>
              {row.detail !== null && <span className={MUTED}>{row.detail}</span>}
              <Raw text={row.raw} />
              <span className={SMALL}>block {row.blockNumber.toString()}</span>
              <TxLink chainId={row.chainId} hash={row.txHash} />
              {row.triggerKey !== null && <span className={MUTED_SMALL} title={row.triggerKey}>trigger {shortHash(row.triggerKey)}</span>}
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
