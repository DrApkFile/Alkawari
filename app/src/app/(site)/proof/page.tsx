import { TxLink } from "../../../components/TxLink.tsx";
import { Deployments } from "../../../components/proof/Deployments.tsx";
import { cellParts, PROOF, type ProofRun, type ProofTx } from "../../../lib/proof.ts";

function Tx({ tx }: { readonly tx: ProofTx }) {
  if (tx.chainId === null) return <code title="no receipt on Base Sepolia, Unichain Sepolia or Lasna: not a transaction">{tx.hash}</code>;
  return (
    <>
      <TxLink chainId={tx.chainId} hash={tx.hash} /> <span className="small muted">({tx.chainName}, block {tx.blockNumber}, {tx.status})</span>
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
    <section className="panel" aria-labelledby={run.anchor}>
      <h2 id={run.anchor}>{run.title}</h2>
      <ul className="ledger">
        {run.claims.map((claim) => (
          <li key={claim.id}>
            <span className="label">{claim.id}</span>
            <span>{claim.claim}</span>
          </li>
        ))}
      </ul>
      {run.header !== null ? (
        <table className="proof">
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
        <ul className="ledger">
          {run.lines.map((line, row) => (
            <li key={row}><span><Cell text={line.cells.join(" ")} txs={line.txs} /></span></li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function ProofPage() {
  return (
    <main>
      <header className="masthead">
        <h1>Proof</h1>
        <p className="lede">
          Runs on the public testnets, each tied to a claim marked proven in the repository&rsquo;s claims file. Every link opens the transaction on a
          block explorer, so you can check it without trusting this page.
        </p>
      </header>
      <p className="muted small">
        Read-only. {PROOF.note} Generated {PROOF.generatedAt} at commit <code>{PROOF.gitCommit}</code>.
      </p>
      <Deployments />
      {PROOF.runs.map((run) => (
        <Run key={run.anchor} run={run} />
      ))}
    </main>
  );
}
