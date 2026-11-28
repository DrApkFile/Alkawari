import { chainInfo, txUrl } from "../lib/chains.ts";

export function shortHash(hash: string): string {
  return hash.length > 18 ? `${hash.slice(0, 10)}…${hash.slice(-6)}` : hash;
}

export function TxLink({ chainId, hash }: { readonly chainId: number; readonly hash: string }) {
  const url = txUrl(chainId, hash);
  const name = chainInfo(chainId)?.name ?? `chain ${chainId}`;
  if (url === null) return <code title={hash}>{shortHash(hash)}</code>;
  return (
    <a className="tx" href={url} target="_blank" rel="noreferrer" title={`${hash} on ${name}`}>
      <code>{shortHash(hash)}</code>
    </a>
  );
}

export function Dash() {
  return <span aria-label="no value yet">—</span>;
}
