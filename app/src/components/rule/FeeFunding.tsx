"use client";

import { useState } from "react";
import { isAddressEqual, type Address } from "viem";
import { chainInfo, LASNA_CHAIN_ID, REACTIVE_SYSTEM_ADDRESS, type Deployment } from "../../lib/chains.ts";
import { confirmsFeeDeposit, feeDepositCall, fundingAmount } from "../../lib/funding.ts";
import type { FeeCredit } from "../../lib/ruleHealthLive.ts";
import { WalletCallButton } from "../wallet/WalletCallButton.tsx";
import { FIELD, LABEL, MUTED_SMALL, NOTICE } from "../ui/styles.ts";

export function FeeFunding({ fee, target, account, onConfirmed }: { readonly fee: FeeCredit; readonly target: Pick<Deployment, "callbackProxy">; readonly account: Address; readonly onConfirmed: () => void }) {
  const [input, setInput] = useState("");
  const [accepted, setAccepted] = useState(false);
  const chain = chainInfo(fee.chainId);
  if (chain === null) return <p className={NOTICE}>No supported network is configured for this service.</p>;
  const expected = fee.chainId === LASNA_CHAIN_ID ? REACTIVE_SYSTEM_ADDRESS : target.callbackProxy;
  const pinned = fee.provider !== null && isAddressEqual(fee.provider, expected);
  const amount = fundingAmount(input, chain.chain.nativeCurrency.decimals);
  const request = pinned && amount !== null && amount > 0n && accepted ? feeDepositCall(fee.chainId, expected, fee.beneficiary, amount) : null;
  const scope = `fees:${fee.chainId}:${fee.beneficiary.toLowerCase()}:${account.toLowerCase()}`;
  return (
    <div className="mt-3">
      <p className={MUTED_SMALL}>A fee deposit settles this contract&rsquo;s debt first, then adds prepaid credit. It does not approve or transfer USDC.</p>
      {!pinned && <p className={NOTICE}>The service provider could not be matched to the pinned deployment. Funding is unavailable until it can be checked.</p>}
      <label className={`${LABEL} mt-2`}>Fee deposit ({chain.chain.nativeCurrency.symbol})<input className={`${FIELD} mt-1`} inputMode="decimal" value={input} onChange={(event) => { setInput(event.target.value); }} placeholder="Choose an amount" /></label>
      {input.trim() !== "" && (amount === null || amount === 0n) && <p className={NOTICE}>Enter a positive amount with no more decimal places than this network supports.</p>}
      <label className="flex items-start gap-2 text-sm mt-3"><input type="checkbox" checked={accepted} onChange={(event) => { setAccepted(event.target.checked); }} className="mt-1" /><span>I understand this funds a shared testnet service, does not reserve credit for my wallet, and has no automatic refund.</span></label>
      <p className={`${MUTED_SMALL} mt-2 wrap-anywhere`}>Beneficiary: {fee.beneficiary}. Service provider: {expected} on {chain.name}.</p>
      <WalletCallButton scope={scope} account={account} label={`Deposit ${input.trim() === "" ? "fee credit" : `${input.trim()} ${chain.chain.nativeCurrency.symbol}`}`} request={request} confirm={confirmsFeeDeposit} onConfirmed={onConfirmed} />
    </div>
  );
}
