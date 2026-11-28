import { getAddress, type Address } from "viem";
import { ActionKind, TESTNET_REGISTRY, TriggerKind, type AddressBookEntry, type VerifiedPlan } from "@alkawari/core";
import type { Check } from "./oracle.ts";
import type { ForkRun } from "./forkRun.ts";
import { usdcUnits, type ExpectedRecipient, type OracleSpecV2 } from "./oracleSpec.ts";

const SECONDS_PER_MINUTE = 60;
const SECONDS_PER_HOUR = 3_600;
const SECONDS_PER_DAY = 86_400;
const BPS_PER_PERCENT = 100;

function check(name: string, expected: unknown, actual: unknown): Check {
  const e = String(expected);
  const a = String(actual);
  return { name, expected: e, actual: a, pass: e === a };
}

function chainIdOf(network: "base" | "unichain"): number {
  const chain = TESTNET_REGISTRY.chains.find((entry) => entry.network === network);
  if (chain === undefined) throw new Error(`registry has no ${network}`);
  return chain.chainId;
}

export function recipientAddress(recipient: ExpectedRecipient, owner: Address, book: readonly AddressBookEntry[]): Address {
  if (recipient.kind === "self") return owner;
  if (recipient.kind === "typed") return getAddress(recipient.address);
  const entry = book.find((candidate) => candidate.label.toLowerCase() === recipient.label.toLowerCase());
  if (entry === undefined) throw new Error(`oracle names address-book entry ${recipient.label}, which the benchmark book lacks`);
  return getAddress(entry.address);
}

function grouped(digits: string): string {
  return digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function amountText(decimal: string): string {
  const [whole = "0", fraction = ""] = decimal.split(".");
  const trimmed = fraction.replace(/0+$/, "");
  return trimmed === "" ? grouped(String(BigInt(whole))) : `${grouped(String(BigInt(whole)))}.${trimmed}`;
}

export function percentText(bps: number): string {
  const whole = Math.floor(bps / BPS_PER_PERCENT);
  const rest = String(bps % BPS_PER_PERCENT).padStart(2, "0").replace(/0+$/, "");
  return rest === "" ? `${whole}%` : `${whole}.${rest}%`;
}

export function everyText(seconds: number): string {
  const units: readonly [number, string][] = [[SECONDS_PER_DAY, "day"], [SECONDS_PER_HOUR, "hour"], [SECONDS_PER_MINUTE, "minute"], [1, "second"]];
  const [size, unit] = units.find(([candidate]) => seconds % candidate === 0) ?? [1, "second"];
  const count = seconds / size;
  return count === 1 ? `Every ${unit},` : `Every ${grouped(String(count))} ${unit}s,`;
}

function minAmountCheck(plan: VerifiedPlan, spec: OracleSpecV2): Check {
  const actual = plan.ruleInput.minAmount;
  if (spec.numbers.minAmount !== null) return check("minimum amount (base units)", usdcUnits(spec.numbers.minAmount), actual);
  if (spec.syntheticTrigger.kind !== "payment") return check("minimum amount (base units)", 0n, actual);
  const payment = usdcUnits(spec.syntheticTrigger.amount);
  return { name: "minimum amount fires on the synthetic payment", expected: `<= ${payment.toString()}`, actual: actual.toString(), pass: actual <= payment };
}

function triggerChecks(plan: VerifiedPlan, spec: OracleSpecV2): Check[] {
  const input = plan.ruleInput;
  if (spec.expectedTrigger === "schedule") {
    return [check("trigger kind", TriggerKind.SCHEDULE, input.triggerKind), check("every (seconds)", spec.numbers.everySeconds, input.everySeconds)];
  }
  const chain = spec.triggerNetwork === null ? [] : [check("trigger chain", chainIdOf(spec.triggerNetwork), input.triggerChainId)];
  return [check("trigger kind", TriggerKind.TOKEN_RECEIVED, input.triggerKind), ...chain, minAmountCheck(plan, spec)];
}

function actionChecks(plan: VerifiedPlan, spec: OracleSpecV2, recipient: Address): Check[] {
  const input = plan.ruleInput;
  const chain = spec.actionNetwork === null ? [] : [check("action chain", chainIdOf(spec.actionNetwork), plan.actionChainId)];
  const value = spec.expectedAction === "send_percent"
    ? [check("action kind", ActionKind.SEND_PERCENT, input.actionKind), check("percent (bps)", spec.numbers.percentBps, input.percentBps)]
    : [check("action kind", ActionKind.SEND_FIXED, input.actionKind), check("amount (base units)", usdcUnits(spec.numbers.amount ?? "0"), input.amount)];
  return [...chain, ...value, check("recipient", recipient, input.recipient)];
}

function summaryChecks(summary: string, spec: OracleSpecV2, recipient: Address): Check[] {
  const value = spec.expectedAction === "send_percent"
    ? `send ${percentText(spec.numbers.percentBps ?? 0)} of that payment`
    : `send ${amountText(spec.numbers.amount ?? "0")} USDC on`;
  const schedule = spec.expectedTrigger === "schedule" ? [check(`summary states "${everyText(spec.numbers.everySeconds ?? 0)}"`, true, summary.startsWith(everyText(spec.numbers.everySeconds ?? 0)))] : [];
  return [check(`summary states "${value}"`, true, summary.includes(value)), check("summary states the full recipient", true, summary.includes(recipient)), ...schedule];
}

export function planChecks(plan: VerifiedPlan, summary: string, spec: OracleSpecV2, book: readonly AddressBookEntry[]): Check[] {
  if (spec.recipient === null) throw new Error("an oracle spec with no recipient cannot be checked");
  const recipient = recipientAddress(spec.recipient, plan.owner, book);
  return [...triggerChecks(plan, spec), ...actionChecks(plan, spec, recipient), ...summaryChecks(summary, spec, recipient)];
}

export function executionChecks(run: ForkRun, plan: VerifiedPlan, spec: OracleSpecV2): Check[] {
  const sent = spec.expectedSent === null ? null : usdcUnits(spec.expectedSent);
  const executed = run.callbackEvents.filter((event) => event.name === "RuleExecuted");
  const kind = spec.expectedTrigger === "schedule" ? TriggerKind.SCHEDULE : TriggerKind.TOKEN_RECEIVED;
  return [
    check("RuleCreated trigger kind (what the engine subscribes to)", kind, run.created.triggerKind),
    check("RuleCreated trigger chain", plan.ruleInput.triggerChainId, run.created.triggerChainId),
    check("RuleCreated every (seconds)", plan.ruleInput.everySeconds, run.created.everySeconds),
    check("executor events", "RuleExecuted", run.callbackEvents.map((event) => event.name).join(",")),
    check("RuleExecuted ruleId", run.created.ruleId, executed[0]?.args["ruleId"]),
    check("RuleExecuted triggerKey", run.triggerKey, executed[0]?.args["triggerKey"]),
    check("RuleExecuted amount (base units)", sent, executed[0]?.args["amount"]),
    check("recipient USDC balance change (base units)", sent, run.recipientDelta),
  ];
}
