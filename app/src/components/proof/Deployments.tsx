import { TESTNET_REGISTRY, type DeploymentEntry } from "@alkawari/core";
import { chainInfo, LASNA_CHAIN_ID } from "../../lib/chains.ts";

function Row({ entry }: { readonly entry: DeploymentEntry }) {
  return (
    <li>
      <span className="label">Deployment {entry.deployment}</span>
      <span>
        {entry.current ? "current: new rules are created here" : `${entry.label}, previous: its recorded runs stay on this page as evidence`}
        {entry.lasnaEngine !== null && <> · engine <code>{entry.lasnaEngine}</code> on {chainInfo(LASNA_CHAIN_ID)?.name ?? "Lasna"}</>}
        {entry.chains.map((chain) => (
          <span key={chain.chainId}> · executor <code>{chain.executor}</code> on {chainInfo(chain.chainId)?.name ?? `chain ${chain.chainId}`}</span>
        ))}
      </span>
    </li>
  );
}

export function Deployments() {
  const listed = TESTNET_REGISTRY.deployments.filter((entry) => entry.lasnaEngine !== null || entry.chains.length > 0);
  return (
    <section className="panel" aria-labelledby="deployments-title">
      <h2 id="deployments-title">Deployments</h2>
      <p className="muted small">Each run below names its transactions; match their contracts against these addresses to see which deployment a run used.</p>
      <ul className="ledger">
        {listed.map((entry) => <Row key={entry.deployment} entry={entry} />)}
      </ul>
    </section>
  );
}
