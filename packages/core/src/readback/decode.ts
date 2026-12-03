import { getAddress, isAddressEqual, type Address } from "viem";
import { ActionKind, TriggerKind, isActionKind, isTriggerKind, type ActionKindValue, type TriggerKindValue } from "../onchain.ts";
import { chainById, type ChainEntry, type Registry } from "../registry.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { AddressBookEntry, DisplayToken, PlanDisplay, RecipientSource, RuleInput, VerifiedPlan } from "../types.ts";
import { recipientSourceOf } from "../verify/recipient.ts";
import { contractSourceOf } from "../verify/contract.ts";
import { SCHEDULE_SUBSCRIPTION_KEY, tokenSubscriptionKey, watchSubscriptionKey, type ChainRule, type CreatedLog } from "./chainRule.ts";

export const READ_BACK_PROBLEMS = ["RULE_NOT_FOUND", "LOG_MISMATCH", "CHAIN_UNKNOWN", "TOKEN_UNKNOWN", "KIND_UNKNOWN"] as const;

export type ReadBackProblem = (typeof READ_BACK_PROBLEMS)[number];

export interface SigningNotes {
  readonly limitsSource: VerifiedPlan["limitsSource"];
  readonly approvalDays: bigint;
}

export interface RuleFields {
  readonly owner: Address;
  readonly actionChainId: number;
  readonly executor: Address;
  readonly ruleInput: RuleInput;
  readonly recipientSource: RecipientSource;
  readonly contractSource: RecipientSource;
  readonly display: PlanDisplay;
}

export interface ReadBackInput {
  readonly chainId: number;
  readonly rule: ChainRule;
  readonly created: CreatedLog;
  readonly addressBook: readonly AddressBookEntry[];
  readonly registry: Registry;
  readonly executor: Address;
}

export type FieldsResult =
  | { readonly ok: true; readonly fields: RuleFields }
  | { readonly ok: false; readonly problem: ReadBackProblem; readonly field: string };

function problem(code: ReadBackProblem, field: string): FieldsResult {
  return { ok: false, problem: code, field };
}

function tokenOn(chain: ChainEntry | undefined, address: Address): DisplayToken | null {
  const token = chain?.tokens.find((candidate) => isAddressEqual(candidate.address, address));
  return token === undefined ? null : { symbol: token.symbol, decimals: token.decimals };
}

function logMismatch(rule: ChainRule, created: CreatedLog): string | null {
  if (!isAddressEqual(created.owner, rule.owner)) return "owner";
  if (created.triggerKind !== rule.triggerKind) return "triggerKind";
  if (created.expiresAt !== rule.expiresAt) return "expiresAt";
  const key = expectedKey(rule, created);
  return key.toLowerCase() === rule.subscriptionKey.toLowerCase() ? null : "subscriptionKey";
}

function isWatchKind(kind: number): boolean {
  return kind === TriggerKind.NFT_SENT || kind === TriggerKind.APPROVAL_GIVEN;
}

function expectedKey(rule: ChainRule, created: CreatedLog): string {
  const contract = getAddress(created.triggerContract);
  const owner = getAddress(rule.owner);
  if (rule.triggerKind === TriggerKind.SCHEDULE) return SCHEDULE_SUBSCRIPTION_KEY;
  if (isWatchKind(rule.triggerKind)) return watchSubscriptionKey(rule.triggerKind, created.triggerChainId, contract, owner);
  return tokenSubscriptionKey(created.triggerChainId, contract, owner);
}

function ruleInputOf(rule: ChainRule, created: CreatedLog, triggerKind: TriggerKindValue, actionKind: ActionKindValue): RuleInput {
  return {
    triggerKind,
    triggerChainId: created.triggerChainId,
    triggerToken: getAddress(created.triggerContract),
    minAmount: created.minAmount,
    everySeconds: created.everySeconds,
    actionKind,
    actionToken: getAddress(rule.actionToken),
    recipient: getAddress(rule.recipient),
    amount: rule.amount,
    percentBps: rule.percentBps,
    perRun: rule.perRun,
    perDay: rule.perDay,
    expiresAt: rule.expiresAt,
    maxRuns: rule.maxRuns,
  };
}

function displayOf(input: RuleInput, registry: Registry, actionChain: ChainEntry): PlanDisplay | string {
  const isSchedule = input.triggerKind === TriggerKind.SCHEDULE;
  const isNft = input.triggerKind === TriggerKind.NFT_SENT;
  const triggerChain = isSchedule ? undefined : chainById(registry, Number(input.triggerChainId));
  const triggerToken = isSchedule || isNft ? null : tokenOn(triggerChain, input.triggerToken);
  if (!isSchedule && triggerChain === undefined) return "triggerChainId";
  if (!isSchedule && !isNft && triggerToken === null) return "triggerToken";
  const isNotify = input.actionKind === ActionKind.NOTIFY;
  const actionToken = isNotify ? null : tokenOn(actionChain, input.actionToken);
  if (!isNotify && actionToken === null) return "actionToken";
  return { triggerChainName: triggerChain?.name ?? null, triggerToken, actionChainName: actionChain.name, actionToken };
}

export function decodeRuleFields(input: ReadBackInput): FieldsResult {
  const { rule, created, registry } = input;
  if (isAddressEqual(rule.owner, ZERO_ADDRESS)) return problem("RULE_NOT_FOUND", "owner");
  const actionChain = chainById(registry, input.chainId);
  if (actionChain === undefined) return problem("CHAIN_UNKNOWN", "actionChainId");
  if (!isTriggerKind(rule.triggerKind)) return problem("KIND_UNKNOWN", "triggerKind");
  if (!isActionKind(rule.actionKind)) return problem("KIND_UNKNOWN", "actionKind");
  const mismatch = logMismatch(rule, created);
  if (mismatch !== null) return problem("LOG_MISMATCH", mismatch);
  const ruleInput = ruleInputOf(rule, created, rule.triggerKind, rule.actionKind);
  const display = displayOf(ruleInput, registry, actionChain);
  if (typeof display === "string") return problem("TOKEN_UNKNOWN", display);
  const owner = getAddress(rule.owner);
  const recipientSource: RecipientSource = ruleInput.actionKind === ActionKind.NOTIFY
    ? { kind: "none" }
    : recipientSourceOf(ruleInput.recipient, owner, input.addressBook);
  const contractSource: RecipientSource = ruleInput.triggerKind === TriggerKind.NFT_SENT
    ? contractSourceOf(ruleInput.triggerToken, input.addressBook)
    : { kind: "none" };
  return {
    ok: true,
    fields: { owner, actionChainId: actionChain.chainId, executor: input.executor, ruleInput, recipientSource, contractSource, display },
  };
}

export function withNotes(fields: RuleFields, notes: SigningNotes): VerifiedPlan {
  const days = notes.approvalDays;
  const perDay = fields.ruleInput.perDay;
  return {
    environment: "testnet",
    owner: fields.owner,
    actionChainId: fields.actionChainId,
    executor: fields.executor,
    ruleInput: fields.ruleInput,
    limitsSource: notes.limitsSource,
    recipientSource: fields.recipientSource,
    contractSource: fields.contractSource,
    approval: { token: fields.ruleInput.actionToken, amount: perDay * days, perDay, days },
    display: fields.display,
  };
}

export type ReadBackResult =
  | { readonly ok: true; readonly plan: VerifiedPlan }
  | { readonly ok: false; readonly problem: ReadBackProblem; readonly field: string };

export function decodeChainRule(input: ReadBackInput, notes: SigningNotes): ReadBackResult {
  const decoded = decodeRuleFields(input);
  return decoded.ok ? { ok: true, plan: withNotes(decoded.fields, notes) } : decoded;
}
