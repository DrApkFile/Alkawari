import { decodeFunctionData, type ContractFunctionReturnType } from "viem";
import { GOALS_ABI } from "./abi.ts";
import { encodeGoals } from "./encode.ts";
import type { CheckedGoals } from "./types.ts";

type StoredPlan = ContractFunctionReturnType<typeof GOALS_ABI, "view", "getPlan">;
type StoredItems = ContractFunctionReturnType<typeof GOALS_ABI, "view", "getItems">;
export function compareGoals(checked: CheckedGoals, actual: StoredPlan, items: StoredItems): readonly string[] {
  const call = encodeGoals(checked);
  if (call === null) return ["The reviewed draft has no deployed signing target."];
  const decoded = decodeFunctionData({ abi: GOALS_ABI, data: call.data });
  if (decoded.functionName !== "createPlan") return ["The reviewed call is not a goals creation."];
  const [terms, expected] = decoded.args;
  const differences: string[] = [];
  if (checked.plan.owner.toLowerCase() !== actual.owner.toLowerCase()) differences.push("owner");
  for (const key of Object.keys(terms) as (keyof typeof terms)[]) {
    const left = terms[key];
    const right = actual.terms[key];
    if (typeof left === "string" && typeof right === "string" ? left.toLowerCase() !== right.toLowerCase() : left !== right) differences.push(`terms.${key}`);
  }
  if (items.length !== expected.length) differences.push("entry count");
  for (const [index, item] of expected.entries()) {
    const read = items[index];
    if (read === undefined) continue;
    if (item.label !== read.label || item.recipient.toLowerCase() !== read.recipient.toLowerCase() || item.target !== read.target || item.intervalSeconds !== read.intervalSeconds) differences.push(`entry ${index + 1}`);
  }
  return differences;
}
