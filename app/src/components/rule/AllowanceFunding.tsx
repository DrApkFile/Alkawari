"use client";

import { useState } from "react";
import { formatUnits } from "viem";
import type { Deployment } from "../../lib/chains.ts";
import { allowanceBudget, allowanceCall, confirmsAllowance, fundingAmount } from "../../lib/funding.ts";
import type { RuleHealthRead } from "../../lib/ruleHealthLive.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { FIELD, LABEL, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function AllowanceFunding({ target, health, onConfirmed }: { readonly target: Deployment; readonly health: RuleHealthRead; readonly onConfirmed: () => void }) {
  const maximum = allowanceBudget(health.snapshot.rule, health.snapshot.now);
  const token = health.token;
  const [input, setInput] = useState(token === null ? "" : formatUnits(maximum, token.decimals));
  if (token === null) return <p className={NOTICE}>This token is not in the pinned registry. Alkawari cannot prepare a token approval for it.</p>;
  const amount = fundingAmount(input, token.decimals);
  const valid = amount !== null && amount <= maximum;
  const request = !valid || health.money.allowance === amount ? null : allowanceCall(target.chainId, token.address, target.executor, amount);
  const scope = `allowance:${target.chainId}:${target.executor.toLowerCase()}:${health.snapshot.rule.owner.toLowerCase()}`;
  return (
    <section className="mt-4 border-t border-white/50 pt-4">
      <h3 className="font-medium">Review the executor&rsquo;s token permission</h3>
      <p className={`${MUTED_SMALL} my-2`}>This sets the total allowance, not an additional amount. It affects every promise this wallet has on this executor. Setting it to zero revokes token permission for all of them; their rules remain stored.</p>
      <label className={LABEL}>Total allowance ({token.symbol})<input className={`${FIELD} mt-1`} inputMode="decimal" value={input} onChange={(event) => { setInput(event.target.value); }} /></label>
      <p className={`${MUTED_SMALL} mt-2`}>Maximum prepared here: {formatUnits(maximum, token.decimals)} {token.symbol}, derived from this rule&rsquo;s daily cap and remaining bounded term. The on-chain per-rule caps still apply.</p>
      {!valid && <p className={NOTICE}>Enter a nonnegative amount no greater than that bounded approval budget.</p>}
      {valid && health.money.allowance === amount && <p className={MUTED_SMALL}>The executor already has this exact allowance.</p>}
      <WalletCallButton scope={scope} account={health.snapshot.rule.owner} label={`Set allowance to ${amount === null ? "—" : formatUnits(amount, token.decimals)} ${token.symbol}`} request={request} confirm={confirmsAllowance} onConfirmed={onConfirmed} />
    </section>
  );
}
