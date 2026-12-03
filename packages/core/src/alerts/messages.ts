import { isAddressEqual, type Address } from "viem";
import { RefusalReason } from "../onchain.ts";
import type { Registry } from "../registry.ts";
import { formatUnits } from "../render/format.ts";
import { watchAlertText, type WatchAlertToken } from "../render/watch.ts";
import { ZERO_ADDRESS } from "../solidity.ts";
import type { AlertEvent } from "./events.ts";

export interface AlertRule {
  readonly owner: string;
  readonly triggerKind: number;
  readonly actionToken: string;
  readonly recipient: string;
  readonly triggerContract: string | null;
}

export interface ChainView {
  readonly name: string;
  readonly explorer: string;
}

const REASON_TEXT: Readonly<Record<string, string>> = {
  RULE_NOT_FOUND: "the executor has no such rule",
  RULE_CANCELLED: "the rule is cancelled",
  RULE_PAUSED: "the rule is paused",
  RULE_EXPIRED: "the rule has expired",
  REPLAYED_TRIGGER: "this trigger was already handled",
  RUN_LIMIT: "the rule reached its run limit",
  PER_RUN_CAP: "the amount is above the per-run limit",
  DAILY_CAP: "the per-day limit is reached",
  INSUFFICIENT_ALLOWANCE: "your approval to the executor is too low",
  INSUFFICIENT_BALANCE: "your balance is too low",
  TRANSFER_FAILED: "the token transfer failed",
  AMOUNT_ZERO: "the amount to send was zero",
  WRONG_ENTRY: "the callback did not match the rule's kind",
};

const REASON_NAMES = new Map<number, string>(Object.entries(RefusalReason).map(([name, value]) => [value, name]));

export function reasonText(reason: number): string {
  const name = REASON_NAMES.get(reason);
  if (name === undefined) return `unknown reason ${reason}`;
  const detail = REASON_TEXT[name];
  return detail === undefined ? name : `${name} (${detail})`;
}

export function tokenFor(registry: Registry, address: string | null): WatchAlertToken | null {
  if (address === null || address.toLowerCase() === ZERO_ADDRESS) return null;
  for (const chain of registry.chains) {
    const found = chain.tokens.find((token) => isAddressEqual(token.address, address as Address));
    if (found !== undefined) return { symbol: found.symbol, decimals: found.decimals };
  }
  return null;
}

function amount(value: bigint, token: WatchAlertToken | null): string {
  return token === null ? `${value.toString()} base units of a token Alkawari does not list` : `${formatUnits(value, token.decimals)} ${token.symbol}`;
}

function soleRegistryToken(registry: Registry): WatchAlertToken | null {
  const all = registry.chains.flatMap((chain) => chain.tokens);
  const first = all[0];
  if (first === undefined || all.some((token) => token.symbol !== first.symbol || token.decimals !== first.decimals)) return null;
  return { symbol: first.symbol, decimals: first.decimals };
}

function body(event: AlertEvent, rule: AlertRule, registry: Registry): { readonly text: string; readonly tx: string } {
  switch (event.kind) {
    case "Watched":
      return { text: `${watchAlertText(rule.triggerKind, event.counterparty, event.value, tokenFor(registry, rule.triggerContract))}. Nothing moved.`, tx: event.originTx };
    case "Alert": {
      const token = rule.triggerContract === null ? soleRegistryToken(registry) : tokenFor(registry, rule.triggerContract);
      return { text: `alert: you received ${amount(event.observedAmount, token)}. Nothing moved.`, tx: event.txHash };
    }
    case "RuleExecuted":
      return { text: `sent ${amount(event.amount, tokenFor(registry, rule.actionToken))} to ${rule.recipient}.`, tx: event.txHash };
    case "RuleRefused":
      return { text: `refused a run: ${reasonText(event.reason)}. Nothing moved.`, tx: event.txHash };
    case "CallbackFailure":
      return { text: `the ${event.entry} callback failed at the proxy (CallbackFailure). Nothing moved.`, tx: event.txHash };
  }
}

export function alertMessage(event: AlertEvent, rule: AlertRule, chain: ChainView, registry: Registry): string {
  const { text, tx } = body(event, rule, registry);
  return `Alkawari rule ${event.ruleId.toString()} on ${chain.name}: ${text}\nTransaction: ${chain.explorer}/tx/${tx}`;
}
