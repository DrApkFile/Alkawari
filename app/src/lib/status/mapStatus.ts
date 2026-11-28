import { RefusalReason } from "@alkawari/core";
import type { Hex } from "viem";
import type { RuleEvent } from "./events.ts";

export type Lifecycle = "Active" | "Paused" | "Cancelled" | "Expired" | "Not found" | "Not found in the scanned blocks" | "—";
export type Watching = "Waiting for engine" | "Watching" | "Not watching" | "No longer watching" | "—";

export interface ScanState {
  readonly ok: boolean;
  readonly complete: boolean;
}

export interface StatusInput {
  readonly events: readonly RuleEvent[];
  readonly executorScan: ScanState;
  readonly engineScan: ScanState | null;
  readonly latestTimestamp: bigint | null;
}

export interface TimelineRow {
  readonly key: string;
  readonly chainId: number;
  readonly txHash: Hex;
  readonly blockNumber: bigint;
  readonly title: string;
  readonly detail: string | null;
  readonly triggerKey: Hex | null;
}

export interface RuleStatus {
  readonly lifecycle: Lifecycle;
  readonly watching: Watching;
  readonly expiresAt: bigint | null;
  readonly counts: { readonly executed: number; readonly refused: number; readonly alerts: number; readonly forwarded: number; readonly failures: number };
  readonly executorTimeline: readonly TimelineRow[];
  readonly engineTimeline: readonly TimelineRow[];
}

type RefusalReasonName = keyof typeof RefusalReason;

const REASON_NAMES = new Map<number, RefusalReasonName>(
  Object.entries(RefusalReason).map(([name, value]) => [value, name as RefusalReasonName]),
);

export function refusalReasonName(reason: number): string {
  return REASON_NAMES.get(reason) ?? `unknown reason ${reason}`;
}

function order(a: RuleEvent, b: RuleEvent): number {
  if (a.chainId !== b.chainId) return 0;
  if (a.blockNumber !== b.blockNumber) return a.blockNumber < b.blockNumber ? -1 : 1;
  return a.logIndex - b.logIndex;
}

function lifecycleOf(input: StatusInput, executorEvents: readonly RuleEvent[]): Lifecycle {
  if (!input.executorScan.ok) return "—";
  const created = executorEvents.find((event) => event.name === "RuleCreated");
  if (created === undefined) return input.executorScan.complete ? "Not found" : "Not found in the scanned blocks";
  if (executorEvents.some((event) => event.name === "RuleCancelled")) return "Cancelled";
  if (input.latestTimestamp !== null && input.latestTimestamp >= created.expiresAt) return "Expired";
  const toggles = executorEvents.filter((event) => event.name === "RulePaused" || event.name === "RuleResumed");
  return toggles.at(-1)?.name === "RulePaused" ? "Paused" : "Active";
}

function watchingOf(input: StatusInput, engineEvents: readonly RuleEvent[]): Watching {
  if (input.engineScan === null || !input.engineScan.ok) return "—";
  const last = engineEvents.filter((event) => event.name === "RuleRegistered" || event.name === "RuleNotRegistered" || event.name === "RuleUnregistered").at(-1);
  if (last === undefined) return "Waiting for engine";
  if (last.name === "RuleRegistered") return "Watching";
  return last.name === "RuleNotRegistered" ? "Not watching" : "No longer watching";
}

function describe(event: RuleEvent): { readonly title: string; readonly detail: string | null; readonly triggerKey: Hex | null } {
  switch (event.name) {
    case "RuleCreated":
      return { title: "Rule created", detail: null, triggerKey: null };
    case "RuleRegistered":
      return { title: "Engine is watching (RuleRegistered)", detail: null, triggerKey: null };
    case "RuleNotRegistered":
      return { title: "Engine did not register the rule (RuleNotRegistered)", detail: null, triggerKey: null };
    case "RuleUnregistered":
      return { title: "Engine stopped watching (RuleUnregistered)", detail: null, triggerKey: null };
    case "TriggerForwarded":
      return { title: "Trigger forwarded by the engine", detail: `observed ${event.observedAmount.toString()} base units`, triggerKey: event.triggerKey };
    case "RuleExecuted":
      return { title: "Executed (RuleExecuted)", detail: `sent ${event.amount.toString()} base units`, triggerKey: event.triggerKey };
    case "RuleRefused":
      return { title: `Refused: ${refusalReasonName(event.reason)}`, detail: "nothing moved", triggerKey: event.triggerKey };
    case "Alert":
      return { title: "Alert recorded", detail: `observed ${event.observedAmount.toString()} base units`, triggerKey: event.triggerKey };
    case "CallbackFailure":
      return { title: "Callback failed at the proxy (CallbackFailure)", detail: "the executor call reverted; nothing moved", triggerKey: event.triggerKey };
    case "RulePaused":
      return { title: "Paused", detail: null, triggerKey: null };
    case "RuleResumed":
      return { title: "Resumed", detail: null, triggerKey: null };
    case "RuleCancelled":
      return { title: "Cancelled", detail: null, triggerKey: null };
  }
}

function row(event: RuleEvent): TimelineRow {
  return { key: `${event.chainId}:${event.txHash}:${event.logIndex}`, chainId: event.chainId, txHash: event.txHash, blockNumber: event.blockNumber, ...describe(event) };
}

function count(events: readonly RuleEvent[], name: RuleEvent["name"]): number {
  return events.filter((event) => event.name === name).length;
}

export function mapStatus(input: StatusInput, engineChainId: number): RuleStatus {
  const sorted = [...input.events].sort(order);
  const engineEvents = sorted.filter((event) => event.chainId === engineChainId);
  const executorEvents = sorted.filter((event) => event.chainId !== engineChainId);
  const created = executorEvents.find((event) => event.name === "RuleCreated");
  return {
    lifecycle: lifecycleOf(input, executorEvents),
    watching: watchingOf(input, engineEvents),
    expiresAt: created?.name === "RuleCreated" ? created.expiresAt : null,
    counts: {
      executed: count(executorEvents, "RuleExecuted"),
      refused: count(executorEvents, "RuleRefused"),
      alerts: count(executorEvents, "Alert"),
      forwarded: count(engineEvents, "TriggerForwarded"),
      failures: count(executorEvents, "CallbackFailure"),
    },
    executorTimeline: executorEvents.map(row),
    engineTimeline: engineEvents.map(row),
  };
}
