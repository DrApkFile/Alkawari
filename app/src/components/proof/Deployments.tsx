import { TESTNET_REGISTRY, type DeploymentEntry } from "@alkawari/core";
import { chainInfo, LASNA_CHAIN_ID } from "../../lib/chains.ts";
import { Panel } from "../ui/Panel.tsx";
import { CODE, H2, LABEL, LEDGER, MUTED_SMALL } from "../ui/styles.ts";

function Row({ entry }: { readonly entry: DeploymentEntry }) {
  return (
    <li>
      <span className={LABEL}>Deployment {entry.deployment}</span>
      <span>
        {entry.current ? "current: new rules are created here" : `${entry.label}, previous: its recorded runs stay on this page as evidence`}
        {entry.lasnaEngine !== null && <> · engine <code className={CODE}>{entry.lasnaEngine}</code> on {chainInfo(LASNA_CHAIN_ID)?.name ?? "Lasna"}</>}
        {entry.chains.map((chain) => (
          <span key={chain.chainId}> · executor <code className={CODE}>{chain.executor}</code> on {chainInfo(chain.chainId)?.name ?? `chain ${chain.chainId}`}</span>
        ))}
      </span>
    </li>
  );
}

export function Deployments() {
  const listed = TESTNET_REGISTRY.deployments.filter((entry) => entry.lasnaEngine !== null || entry.chains.length > 0);
  return (
    <Panel labelledBy="deployments-title">
      <h2 id="deployments-title" className={H2}>Deployments</h2>
      <p className={`${MUTED_SMALL} mb-2`}>Each run below names its transactions; match their contracts against these addresses to see which deployment a run used.</p>
      <ul className={LEDGER}>
        {listed.map((entry) => <Row key={entry.deployment} entry={entry} />)}
      </ul>
    </Panel>
  );
}
