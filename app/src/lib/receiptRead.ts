import type { Hex } from "viem";
import { decodeRuleFields, type AddressBookEntry, type Registry } from "@alkawari/core";
import { chainRuleFacts, type Fact } from "./chainFacts.ts";
import { deploymentFor, LEGACY_DEPLOYMENT } from "./chains.ts";
import { readRuleBack, type ReadBackIo } from "./readback.ts";
import { checkReceipt, type ReceiptCheck } from "./receiptCheck.ts";
import type { SignedRecord } from "./signedRules.ts";

export const READ_RETRIES = 3;
export const READ_RETRY_MS = 5_000;
export const NOT_READABLE_YET = "Not readable yet — read again";

export interface RetryDeps {
  readonly sleep: (ms: number) => Promise<void>;
  readonly onRetry: (retry: number) => void;
}

export async function withRetries<T extends { readonly kind: string }>(once: () => Promise<T>, deps: RetryDeps): Promise<T> {
  let result = await once();
  for (let retry = 1; retry <= READ_RETRIES && result.kind === "not_yet"; retry += 1) {
    deps.onRetry(retry);
    await deps.sleep(READ_RETRY_MS);
    result = await once();
  }
  return result;
}

export async function readReceiptOnce(io: ReadBackIo, record: SignedRecord, book: readonly AddressBookEntry[], registry: Registry): Promise<ReceiptCheck> {
  const deploymentId = record.deployment ?? LEGACY_DEPLOYMENT;
  const deployment = deploymentFor(deploymentId, record.chainId);
  if (deployment === null) return { kind: "unreadable", message: `Alkawari deployment ${deploymentId} has no executor on chain ${record.chainId}.` };
  const read = await readRuleBack(io, deployment, BigInt(record.ruleId), record.createTxHash);
  if (!read.ok) return { kind: read.transient ? "not_yet" : "unreadable", message: read.message };
  return checkReceipt(record, read.value, book, registry);
}

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type ChainRuleRead =
  | { readonly kind: "ready"; readonly facts: readonly Fact[] }
  | { readonly kind: "not_yet"; readonly message: string }
  | { readonly kind: "unreadable"; readonly message: string };

export async function readChainRuleOnce(io: ReadBackIo, deploymentId: number, chainId: number, ruleId: bigint, createTx: Hex | null, registry: Registry): Promise<ChainRuleRead> {
  const deployment = deploymentFor(deploymentId, chainId);
  if (deployment === null) return { kind: "unreadable", message: `Alkawari deployment ${deploymentId} has no executor on chain ${chainId}.` };
  const read = await readRuleBack(io, deployment, ruleId, createTx);
  if (!read.ok) return { kind: read.transient ? "not_yet" : "unreadable", message: read.message };
  const decoded = decodeRuleFields({ chainId: deployment.chainId, rule: read.value.rule, created: read.value.created, addressBook: [], registry, executor: deployment.executor });
  if (decoded.ok) return { kind: "ready", facts: chainRuleFacts(decoded.fields, read.value.rule) };
  if (decoded.problem === "RULE_NOT_FOUND") return { kind: "not_yet", message: `The executor does not show rule ${ruleId.toString()} yet.` };
  return { kind: "unreadable", message: `The rule could not be decoded (${decoded.problem} on ${decoded.field}).` };
}
