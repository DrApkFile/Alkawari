"use client";

import type { GoalSettings } from "@alkawari/core/goals";
import { TESTNET_LIMITS } from "@alkawari/core";
import { INPUT, LABEL, MUTED_SMALL } from "../ui/styles.ts";

export function GoalSettingsFields({ value, change, disabled }: { readonly value: GoalSettings; readonly change: (next: GoalSettings) => void; readonly disabled: boolean }) {
  const fields = [["perRun", "Maximum USDC per trigger"], ["perDay", "This plan's daily cap (USDC)"], ["walletPerDay", "Shared goals daily cap (USDC)"], ["protectedBalance", "Keep this balance (USDC)"]] as const;
  return <fieldset disabled={disabled} className="grid grid-cols-1 sm:grid-cols-2 gap-4 mt-4">
    <label className={LABEL}>Pay on<select className={`${INPUT} mt-1`} value={value.network} onChange={(event) => { const network = event.target.value; if (network === "base" || network === "unichain") change({ ...value, network }); }}><option value="base">Base Sepolia</option><option value="unichain">Unichain Sepolia</option></select></label>
    <label className={LABEL}>Stops after (days)<input className={`${INPUT} mt-1`} type="number" min="1" max={Number(TESTNET_LIMITS.DEFAULT_EXPIRY_DAYS)} value={value.expiresInDays} onChange={(event) => { change({ ...value, expiresInDays: Number(event.target.value) }); }} /></label>
    {fields.map(([key, label]) => <label key={key} className={LABEL}>{label}<input className={`${INPUT} mt-1`} inputMode="decimal" value={value[key]} onChange={(event) => { change({ ...value, [key]: event.target.value }); }} /></label>)}
    <p className={`${MUTED_SMALL} sm:col-span-2`}>The shared cap and balance floor apply across your plans on the goals executor for the chosen chain. Existing promises, other approvals and your own wallet spending are outside this policy. A schedule expires within the testnet schedule limit.</p>
  </fieldset>;
}
