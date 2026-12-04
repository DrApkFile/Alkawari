import { TxLink } from "../../../components/TxLink.tsx";
import { PageHeader } from "../../../components/ui/PageHeader.tsx";
import { Panel } from "../../../components/ui/Panel.tsx";
import { CODE, H2, LABEL, LEDGER, MAIN, MUTED_SMALL, PROOF_TABLE } from "../../../components/ui/styles.ts";
import { Deployments } from "../../../components/proof/Deployments.tsx";
import { cellParts, PROOF, type ProofRun, type ProofTx } from "../../../lib/proof.ts";

function Tx({ tx }: { readonly tx: ProofTx }) {
  if (tx.chainId === null) return <code className={CODE} title="no receipt on Base Sepolia, Unichain Sepolia or Lasna: not a transaction">{tx.hash}</code>;
  return (
    <>
      <TxLink chainId={tx.chainId} hash={tx.hash} /> <span className={MUTED_SMALL}>({tx.chainName}, block {tx.blockNumber}, {tx.status})</span>
    </>
  );
}

function Cell({ text, txs }: { readonly text: string; readonly txs: readonly ProofTx[] }) {
  return (
    <>
      {cellParts(text, txs).map((part, index) => (part.kind === "text" ? <span key={index}>{part.text}</span> : <Tx key={index} tx={part.tx} />))}
    </>
  );
}

function Run({ run }: { readonly run: ProofRun }) {
  return (
    <Panel labelledBy={run.anchor}>
      <h2 id={run.anchor} className={H2}>{run.title}</h2>
      <ul className={LEDGER}>
        {run.claims.map((claim) => (
          <li key={claim.id}>
            <span className={LABEL}>{claim.id}</span>
            <span>{claim.claim}</span>
          </li>
        ))}
      </ul>
      {run.header !== null ? (
        <table className={PROOF_TABLE}>
          <thead>
            <tr>{run.header.map((cell, index) => <th key={index}>{cell}</th>)}</tr>
          </thead>
          <tbody>
            {run.lines.map((line, row) => (
              <tr key={row}>{line.cells.map((cell, index) => <td key={index}><Cell text={cell} txs={line.txs} /></td>)}</tr>
            ))}
          </tbody>
        </table>
      ) : (
        <ul className={LEDGER}>
          {run.lines.map((line, row) => (
            <li key={row}><span><Cell text={line.cells.join(" ")} txs={line.txs} /></span></li>
          ))}
        </ul>
      )}
    </Panel>
  );
}

export default function ProofPage() {
  return (
    <main className={MAIN}>
      <PageHeader title="Proof">
        Runs on the public testnets, each tied to a claim marked proven in the repository&rsquo;s claims file. Every link opens the transaction on a
        block explorer, so you can check it without trusting this page.
      </PageHeader>
      <p className={`${MUTED_SMALL} my-3`}>
        Read-only. {PROOF.note} Generated {PROOF.generatedAt} at commit <code className={CODE}>{PROOF.gitCommit}</code>.
      </p>
      <Deployments />
      {PROOF.runs.map((run) => (
        <Run key={run.anchor} run={run} />
      ))}
    </main>
  );
}
