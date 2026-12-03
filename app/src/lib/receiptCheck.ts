import {
  compareReadBack,
  decodeChainRule,
  decodeCreateRuleCalldata,
  type AddressBookEntry,
  type FieldChange,
  type LineChange,
  type ReadBackProblem,
  type Registry,
  type SigningNotes,
} from "@alkawari/core";
import type { ChainReadBack } from "./readback.ts";
import type { SigningNotesWire } from "./planApi.ts";
import type { SignedRecord } from "./signedRules.ts";

export type ReceiptCheck =
  | { readonly kind: "match"; readonly rendered: string }
  | {
      readonly kind: "mismatch";
      readonly rendered: string;
      readonly fieldChanges: readonly FieldChange[];
      readonly lineChanges: readonly LineChange[];
      readonly onlyLocalText: boolean;
    }
  | { readonly kind: "unreadable"; readonly message: string }
  | { readonly kind: "not_yet"; readonly message: string };

const PROBLEM_TEXT: Readonly<Record<ReadBackProblem, string>> = {
  RULE_NOT_FOUND: "The executor has no rule with this number.",
  LOG_MISMATCH: "The RuleCreated event does not agree with the executor's stored rule.",
  CHAIN_UNKNOWN: "This chain has no Alkawari executor.",
  TOKEN_UNKNOWN: "The rule names a token Alkawari does not list.",
  KIND_UNKNOWN: "The rule has a trigger or action kind Alkawari does not know.",
};

export function notesFromWire(notes: SigningNotesWire): SigningNotes {
  return { limitsSource: notes.limitsSource, approvalDays: BigInt(notes.approvalDays) };
}

export function checkReceipt(record: SignedRecord, chain: ChainReadBack, book: readonly AddressBookEntry[], registry: Registry): ReceiptCheck {
  const signedInput = decodeCreateRuleCalldata(record.createRuleData);
  if (signedInput === null) return { kind: "unreadable", message: "The createRule call saved at signing can't be decoded." };
  const decoded = decodeChainRule(
    { chainId: record.chainId, rule: chain.rule, created: chain.created, addressBook: book, registry, executor: chain.executor },
    notesFromWire(record.notes),
  );
  if (!decoded.ok && decoded.problem === "RULE_NOT_FOUND") return { kind: "not_yet", message: `The executor does not show rule ${record.ruleId} yet. A public RPC can lag a few seconds behind a new block.` };
  if (!decoded.ok) return { kind: "unreadable", message: `${PROBLEM_TEXT[decoded.problem]} (field ${decoded.field})` };
  const result = compareReadBack({ summary: record.summary, actionChainId: record.chainId, ruleInput: signedInput }, decoded.plan, registry);
  if (result.matches) return { kind: "match", rendered: result.rendered };
  return {
    kind: "mismatch",
    rendered: result.rendered,
    fieldChanges: result.fieldChanges,
    lineChanges: result.lineChanges,
    onlyLocalText: result.fieldChanges.length === 0,
  };
}
