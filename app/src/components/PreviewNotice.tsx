"use client";

import { useEffect, useState } from "react";
import { erc20Abi } from "viem";
import { publicClient } from "../lib/clients.ts";
import { shownAmount } from "../lib/format.ts";
import { PREVIEW_NOTE, PREVIEW_OWNER, readPreviewFunds, type Erc20Reader, type PreviewFunds } from "../lib/preview.ts";
import { Raw } from "./common/Raw.tsx";

type Funds = { readonly phase: "reading" } | { readonly phase: "read"; readonly funds: PreviewFunds } | { readonly phase: "failed" };

function reader(chainId: number): Erc20Reader {
  const client = publicClient(chainId);
  return {
    balanceOf: (token, owner) => client.readContract({ address: token, abi: erc20Abi, functionName: "balanceOf", args: [owner] }),
    allowance: (token, owner, spender) => client.readContract({ address: token, abi: erc20Abi, functionName: "allowance", args: [owner, spender] }),
  };
}

export function PreviewNotice({ chainId, chainName }: { readonly chainId: number | null; readonly chainName: string | null }) {
  const [funds, setFunds] = useState<Funds>({ phase: "reading" });

  useEffect(() => {
    if (chainId === null) return;
    setFunds({ phase: "reading" });
    readPreviewFunds(reader(chainId), chainId, PREVIEW_OWNER)
      .then((read) => { setFunds(read === null ? { phase: "failed" } : { phase: "read", funds: read }); })
      .catch(() => { setFunds({ phase: "failed" }); });
  }, [chainId]);

  return (
    <section className="panel" aria-label="Preview wallet" data-testid="preview-wallet">
      <p className="tag">{PREVIEW_NOTE}</p>
      <p>Previewing as <code className="address">{PREVIEW_OWNER}</code> (DEMO). Connect a wallet to sign.</p>
      {chainId !== null && funds.phase === "read" && (
        <p className="small">
          On {chainName}: holds {shownAmount(funds.funds.balance, funds.funds.token).text}
          <Raw text={`${funds.funds.balance.toString()} base units`} />
          , executor approved for {shownAmount(funds.funds.allowance, funds.funds.token).text}
          <Raw text={`${funds.funds.allowance.toString()} base units`} />
        </p>
      )}
      {chainId !== null && funds.phase === "failed" && <p className="small stale">Could not read the preview wallet&rsquo;s balance on {chainName}; nothing changed.</p>}
    </section>
  );
}
