import { isAddressEqual } from "viem";
import { summarySha256, decodeCreateRuleCalldata, type Registry } from "@alkawari/core";
import { z } from "zod";
import { deploymentFor } from "./chains.ts";
import { createdLogIn, type ReadBackIo } from "./readback.ts";
import type { ReceiptCheck } from "./receiptCheck.ts";
import { readReceiptOnce } from "./receiptRead.ts";
import { deploymentOfRecord, signedRecordSchema, type SignedRecord } from "./signedRules.ts";

export const MAX_RECEIPT_BYTES = 100_000;
const TX_HASH = /^0x[0-9a-fA-F]{64}$/;
const envelope = z.strictObject({ format: z.literal("alkawari-receipt"), version: z.literal(1), record: signedRecordSchema, summaryHash: z.string().regex(TX_HASH) });
export interface ReceiptTarget { readonly deployment: number; readonly chainId: number; readonly ruleId: bigint }
export type ImportedReceipt = { readonly ok: true; readonly record: SignedRecord } | { readonly ok: false; readonly message: string };

export function exportReceipt(record: SignedRecord): string {
  return JSON.stringify({ format: "alkawari-receipt", version: 1, record, summaryHash: summarySha256(record.summary) }, null, 2);
}

export function importReceipt(text: string, target: ReceiptTarget): ImportedReceipt {
  if (new TextEncoder().encode(text).length > MAX_RECEIPT_BYTES) return { ok: false, message: "This receipt file is too large." };
  let value: unknown;
  try { value = JSON.parse(text); } catch { return { ok: false, message: "This file is not a readable JSON receipt." }; }
  const parsed = envelope.safeParse(value);
  if (!parsed.success) return { ok: false, message: "This file is not a supported Alkawari receipt." };
  const { record, summaryHash } = parsed.data;
  if (deploymentOfRecord(record) !== target.deployment || record.chainId !== target.chainId || record.ruleId !== target.ruleId.toString()) return { ok: false, message: "This receipt belongs to another rule, network or deployment. Open that rule's receipt page to check it." };
  if (summaryHash !== summarySha256(record.summary)) return { ok: false, message: "The summary fingerprint does not match the file. Export a fresh copy from the original browser." };
  if (!TX_HASH.test(record.createTxHash) || decodeCreateRuleCalldata(record.createRuleData) === null) return { ok: false, message: "The file does not contain a valid creation transaction and createRule call." };
  return { ok: true, record };
}

export async function verifyImportedReceipt(io: ReadBackIo, target: ReceiptTarget, record: SignedRecord, registry: Registry): Promise<ReceiptCheck> {
  if (deploymentOfRecord(record) !== target.deployment || record.chainId !== target.chainId || record.ruleId !== target.ruleId.toString()) return { kind: "unreadable", message: "This receipt belongs to another rule, network or deployment." };
  const deployment = deploymentFor(target.deployment, target.chainId);
  if (deployment === null) return { kind: "unreadable", message: "This deployment has no executor on that network." };
  try {
    const logs = await io.txLogs(target.chainId, record.createTxHash);
    const created = createdLogIn(logs, deployment.executor, target.ruleId);
    if (created === null) return { kind: "unreadable", message: "The claimed creation transaction has no matching RuleCreated event from this executor." };
    const stored = deployment.abi === "v3" ? await io.getRuleView(target.chainId, deployment.executor, target.ruleId) : await io.getRule(target.chainId, deployment.executor, target.ruleId);
    if (!isAddressEqual(created.owner, stored.owner)) return { kind: "unreadable", message: "The creation receipt and stored rule disagree about the owner." };
  } catch {
    return { kind: "not_yet", message: "Could not verify the creation receipt on chain. Nothing was imported as trusted signing history; try reading again." };
  }
  return readReceiptOnce(io, record, [], registry);
}
