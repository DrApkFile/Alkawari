import { isAddressEqual, type Address } from "viem";
import { ActionKind, TriggerKind } from "../onchain.ts";
import { chainById, type Registry } from "../registry.ts";
import { formatEvery, formatPercent, formatUnits, formatUtc } from "../render/format.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { RuleInput } from "../types.ts";

export interface RuleSide {
  readonly actionChainId: number;
  readonly ruleInput: RuleInput;
}

export type DiffField = "actionChain" | keyof RuleInput;

export interface FieldChange {
  readonly field: DiffField;
  readonly label: string;
  readonly before: string;
  readonly after: string;
}

const TRIGGER_TEXT: Readonly<Record<number, string>> = {
  [TriggerKind.TOKEN_RECEIVED]: "when you receive a payment",
  [TriggerKind.SCHEDULE]: "on a fixed schedule",
  [TriggerKind.NFT_SENT]: "when an NFT leaves your wallet",
  [TriggerKind.APPROVAL_GIVEN]: "when you approve someone to spend a token",
};

const ACTION_TEXT: Readonly<Record<number, string>> = {
  [ActionKind.SEND_PERCENT]: "send a percentage of the payment",
  [ActionKind.SEND_FIXED]: "send a fixed amount",
  [ActionKind.NOTIFY]: "record an alert (no funds move)",
};

function chainText(registry: Registry, chainId: bigint | number): string {
  if (BigInt(chainId) === 0n) return "none";
  return chainById(registry, Number(chainId))?.name ?? `chain ${chainId.toString()}`;
}

function tokenOf(registry: Registry, address: Address): { readonly symbol: string; readonly decimals: number } | null {
  for (const chain of registry.chains) {
    const token = chain.tokens.find((candidate) => isAddressEqual(candidate.address, address));
    if (token !== undefined) return token;
  }
  return null;
}

function tokenText(registry: Registry, address: Address): string {
  if (isAddressEqual(address, ZERO_ADDRESS)) return "none";
  const token = tokenOf(registry, address);
  return token === null ? address : `${token.symbol} (${address})`;
}

function amountText(registry: Registry, value: bigint, token: Address): string {
  const found = tokenOf(registry, token);
  return found === null ? `${value.toString()} base units` : `${formatUnits(value, found.decimals)} ${found.symbol}`;
}

type Row = readonly [DiffField, string, (side: RuleSide) => string | bigint | number, (side: RuleSide) => string];

function rows(registry: Registry): readonly Row[] {
  const action = (side: RuleSide) => side.ruleInput.actionToken;
  const money = (pick: (input: RuleInput) => bigint) => (side: RuleSide) => amountText(registry, pick(side.ruleInput), action(side));
  return [
    ["actionChain", "Network the action runs on", (s) => s.actionChainId, (s) => chainText(registry, s.actionChainId)],
    ["triggerKind", "Starts", (s) => s.ruleInput.triggerKind, (s) => TRIGGER_TEXT[s.ruleInput.triggerKind] ?? `kind ${s.ruleInput.triggerKind}`],
    ["triggerChainId", "Payment watched on", (s) => s.ruleInput.triggerChainId, (s) => chainText(registry, s.ruleInput.triggerChainId)],
    ["triggerToken", "Payment token", (s) => s.ruleInput.triggerToken.toLowerCase(), (s) => tokenText(registry, s.ruleInput.triggerToken)],
    ["minAmount", "Smallest payment that counts", (s) => s.ruleInput.minAmount,
      (s) => (s.ruleInput.minAmount === 0n ? "any amount" : amountText(registry, s.ruleInput.minAmount, s.ruleInput.triggerToken))],
    ["everySeconds", "Repeats", (s) => s.ruleInput.everySeconds,
      (s) => (s.ruleInput.everySeconds === 0n ? "not a schedule" : formatEvery(s.ruleInput.everySeconds))],
    ["actionKind", "Does", (s) => s.ruleInput.actionKind, (s) => ACTION_TEXT[s.ruleInput.actionKind] ?? `kind ${s.ruleInput.actionKind}`],
    ["actionToken", "Token sent", (s) => s.ruleInput.actionToken.toLowerCase(), (s) => tokenText(registry, s.ruleInput.actionToken)],
    ["recipient", "Recipient", (s) => s.ruleInput.recipient.toLowerCase(),
      (s) => (isAddressEqual(s.ruleInput.recipient, ZERO_ADDRESS) ? "nobody" : s.ruleInput.recipient)],
    ["amount", "Fixed amount", (s) => s.ruleInput.amount, money((input) => input.amount)],
    ["percentBps", "Percentage", (s) => s.ruleInput.percentBps, (s) => formatPercent(s.ruleInput.percentBps)],
    ["perRun", "Most per run", (s) => s.ruleInput.perRun, money((input) => input.perRun)],
    ["perDay", "Most per UTC day", (s) => s.ruleInput.perDay, money((input) => input.perDay)],
    ["expiresAt", "Stops on", (s) => s.ruleInput.expiresAt, (s) => formatUtc(s.ruleInput.expiresAt)],
    ["maxRuns", "Most runs", (s) => s.ruleInput.maxRuns,
      (s) => (s.ruleInput.maxRuns === 0 ? "no limit" : s.ruleInput.maxRuns.toLocaleString("en-US"))],
  ];
}

export function diffRules(before: RuleSide, after: RuleSide, registry: Registry): FieldChange[] {
  return rows(registry).flatMap(([field, label, value, text]) =>
    value(before) === value(after) ? [] : [{ field, label, before: text(before), after: text(after) }],
  );
}
