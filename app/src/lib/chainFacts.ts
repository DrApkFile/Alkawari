import { ActionKind, TriggerKind, formatEvery, formatPercent, formatUtc, type ChainRule, type RuleFields } from "@alkawari/core";
import { shownAmount, type ShownAmount } from "./format.ts";

export interface Fact {
  readonly label: string;
  readonly value: string;
  readonly raw: string | null;
}

function amountFact(label: string, amount: ShownAmount): Fact {
  return { label, value: amount.text, raw: amount.raw };
}

function plain(label: string, value: string): Fact {
  return { label, value, raw: null };
}

function triggerText(fields: RuleFields): string {
  const input = fields.ruleInput;
  if (input.triggerKind === TriggerKind.SCHEDULE) return formatEvery(input.everySeconds);
  const token = fields.display.triggerToken;
  const minimum = input.minAmount === 0n ? "" : ` of at least ${shownAmount(input.minAmount, token).text}`;
  return `the owner receives ${token?.symbol ?? "a token"} on ${fields.display.triggerChainName ?? "another chain"}${minimum}`;
}

function actionFacts(fields: RuleFields): Fact[] {
  const input = fields.ruleInput;
  const token = fields.display.actionToken;
  if (input.actionKind === ActionKind.NOTIFY) return [plain("Action", "record an alert; no funds move")];
  const what = input.actionKind === ActionKind.SEND_PERCENT ? `send ${formatPercent(input.percentBps)} of the payment` : `send ${shownAmount(input.amount, token).text}`;
  return [
    plain("Action", `${what} on ${fields.display.actionChainName} to ${input.recipient}`),
    amountFact("Per-run cap", shownAmount(input.perRun, token)),
    amountFact("Per-day cap", shownAmount(input.perDay, token)),
  ];
}

export function chainRuleFacts(fields: RuleFields, rule: ChainRule): Fact[] {
  const state = rule.cancelled ? "cancelled" : rule.paused ? "paused" : "not cancelled, not paused";
  return [
    plain("Owner", fields.owner),
    plain("When", triggerText(fields)),
    ...actionFacts(fields),
    plain("Expires", formatUtc(fields.ruleInput.expiresAt)),
    plain("Runs so far", rule.maxRuns === 0 ? `${rule.runs}` : `${rule.runs} of at most ${rule.maxRuns}`),
    plain("State", state),
  ];
}
