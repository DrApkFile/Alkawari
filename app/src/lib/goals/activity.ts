import { formatUnits, parseEventLogs, type Hex, type Log } from "viem";
import { GOALS_ABI, goalReasonName } from "@alkawari/core/goals";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../abi.ts";
import { chainInfo, LASNA_CHAIN_ID } from "../chains.ts";
import { publicClient } from "../clients.ts";
import type { GoalsDeployment } from "./deployments.ts";

export interface GoalActivityRow { readonly key: string; readonly chainId: number; readonly block: bigint; readonly index: number; readonly hash: Hex; readonly label: string; readonly registration: "registered" | "rejected" | "closed" | null }
export interface GoalActivityPage { readonly rows: readonly GoalActivityRow[]; readonly actionNext: bigint | null; readonly engineNext: bigint | null }
const ACTION_EVENTS = [...GOALS_ABI, ...EXECUTOR_EVENTS_ABI] as const;
function row(log: Log, chainId: number, label: string, registration: GoalActivityRow["registration"] = null): GoalActivityRow[] {
  if (log.blockNumber === null || log.logIndex === null || log.transactionHash === null) return [];
  return [{ key: `${chainId}:${log.transactionHash}:${log.logIndex}`, chainId, block: log.blockNumber, index: log.logIndex, hash: log.transactionHash, label, registration }];
}
async function scan(chainId: number, address: GoalsDeployment["executor"], floor: bigint, before?: bigint | null) {
  if (before === null) return { logs: [] as Log[], next: null };
  const client = publicClient(chainId);
  const range = chainInfo(chainId)?.logRange;
  if (range === undefined) throw new Error("No configured event range");
  const end = before ?? await client.getBlockNumber();
  if (end < floor) return { logs: [] as Log[], next: null };
  const start = end - range + 1n > floor ? end - range + 1n : floor;
  const logs = await client.getLogs({ address, fromBlock: start, toBlock: end });
  return { logs, next: start > floor ? start - 1n : null };
}
export async function readGoalActivity(target: GoalsDeployment, id: bigint, before?: Pick<GoalActivityPage, "actionNext" | "engineNext">): Promise<GoalActivityPage> {
  const [action, engine] = await Promise.all([scan(target.chainId, target.executor, target.deployBlock, before?.actionNext), scan(LASNA_CHAIN_ID, target.engine, target.engineDeployBlock, before?.engineNext)]);
  const rows: GoalActivityRow[] = [];
  for (const log of parseEventLogs({ abi: ACTION_EVENTS, logs: action.logs, strict: true })) {
    if (log.address.toLowerCase() !== target.executor.toLowerCase()) continue;
    if (!("planId" in log.args ? log.args.planId === id : "ruleId" in log.args && log.args.ruleId === id)) continue;
    let label: string = log.eventName;
    if (log.eventName === "GoalItemPaid") label = `Entry ${log.args.itemIndex + 1n}: paid ${formatUnits(log.args.amount, 6)} USDC`;
    if (log.eventName === "GoalRunRefused" || log.eventName === "GoalAllocationStopped") label = `${log.eventName === "GoalRunRefused" ? "Refused" : "Allocation stopped"}: ${goalReasonName(log.args.reason)}`;
    if (log.eventName === "RuleRefused") continue;
    if (log.eventName === "RuleExecuted") label = `Settled ${formatUnits(log.args.amount, 6)} USDC`;
    rows.push(...row(log, target.chainId, label));
  }
  for (const log of parseEventLogs({ abi: ENGINE_EVENTS_ABI, logs: engine.logs, strict: true })) {
    if (log.address.toLowerCase() !== target.engine.toLowerCase()) continue;
    if (log.args.chainId !== BigInt(target.chainId) || log.args.executor.toLowerCase() !== target.executor.toLowerCase() || log.args.ruleId !== id) continue;
    const registration = log.eventName === "RuleRegistered" ? "registered" : log.eventName === "RuleNotRegistered" ? "rejected" : log.eventName === "RuleUnregistered" ? "closed" : null;
    rows.push(...row(log, LASNA_CHAIN_ID, log.eventName, registration));
  }
  return { rows, actionNext: action.next, engineNext: engine.next };
}
export function mergeGoalActivity(old: readonly GoalActivityRow[], next: readonly GoalActivityRow[]): readonly GoalActivityRow[] {
  return [...new Map([...old, ...next].map((item) => [item.key, item])).values()].sort((a, b) => a.chainId - b.chainId || (a.block > b.block ? -1 : a.block < b.block ? 1 : b.index - a.index));
}
