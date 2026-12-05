import { BaseError, decodeErrorResult, isHex, type Address, type Hex } from "viem";
import { PREFLIGHT_ABI } from "./abi.ts";

export type PreflightStep = "approve" | "createRule";

export type StepResult =
  | { readonly kind: "passes" }
  | { readonly kind: "reverts"; readonly name: string; readonly message: string }
  | { readonly kind: "unchecked"; readonly message: string };

export interface PreflightReport {
  readonly blockNumber: bigint | null;
  readonly blockTimestamp: bigint | null;
  readonly approve: StepResult | null;
  readonly createRule: StepResult;
}

export interface CallTx {
  readonly to: Address;
  readonly data: Hex;
  readonly value?: bigint;
}

export interface PreflightClient {
  readonly latestBlock: () => Promise<{ readonly number: bigint; readonly timestamp: bigint }>;
  readonly call: (tx: CallTx & { readonly account: Address; readonly blockNumber: bigint }) => Promise<unknown>;
}

const REVERT_MESSAGES: Readonly<Record<string, string>> = {
  GoalInvalid: "The executor refused these goals terms. Review the amounts, trigger and expiry.",
  GoalPriorityInvalid: "Due bills must precede savings and fit the reviewed limits in full.",
  GoalLabelInvalid: "The executor refused an entry label.",
  GoalPolicyChanged: "Your shared goals policy changed after review. Read it again and review a fresh plan.",
  GoalPolicyMismatch: "This plan does not match the current shared goals policy. Change the policy separately first.",
  GoalNotOwner: "Only the creating wallet can manage this goals plan.",
  GoalNotFound: "The executor has no goals plan with this number.",
  GoalAlreadyStopped: "This goals plan is permanently stopped.",
  GoalStateUnchanged: "This goals plan already has that state.",
  CapacityReached: "The executor is full for this kind of rule, or you already have the most schedule rules allowed. Cancel an old rule or try later.",
  LimitAboveMax: "A limit or the expiry is above what the executor allows.",
  LimitInvalid: "A limit is zero, or a notify rule was given money limits.",
  TokenNotAllowed: "The executor does not accept this token.",
  RecipientInvalid: "The executor does not accept this recipient.",
  PercentInvalid: "The executor does not accept this percentage.",
  ScheduleTooFrequent: "The schedule runs more often than the executor allows.",
  LoopRisk: "The rule could trigger itself.",
  TriggerInvalid: "The executor does not accept this trigger.",
  ActionInvalid: "The executor does not accept this action.",
  IncompatibleBlocks: "A percentage needs a payment trigger.",
  AmountInvalid: "The executor does not accept this amount.",
  ExpiryInvalid: "The executor does not accept this expiry.",
  DecimalsMismatch: "The trigger and action tokens have different decimals.",
  AlertOnlyTrigger: "An NFT or approval trigger can only record an alert; the executor refuses a money action on it.",
  WatchCrossChain: "An NFT or approval alert must watch the same network its executor is on.",
  NotAnNft: "The chain says this contract is not an ERC-721 contract (its ERC-165 answers are wrong or missing). Nothing was created.",
  RuleNotFound: "The executor has no rule with this number.",
  NotRuleOwner: "Only the wallet that created the rule can manage it.",
  RuleStateUnchanged: "The rule is already in that state. Read its current state before acting again.",
  RuleIsCancelled: "The rule is already cancelled.",
  ERC20InvalidSpender: "The token refused the executor as a spender.",
  ERC20InvalidApprover: "The token refused your wallet as the approver.",
  Error: "The token contract refused the call.",
  Panic: "The contract stopped with an internal error.",
};

export const NOTHING_SENT = "Nothing was sent; no signature was asked for.";

function hexData(value: unknown): Hex | null {
  return isHex(value) && value.length > 2 ? value : null;
}

function revertDataOf(error: unknown): Hex | null {
  if (typeof error !== "object" || error === null) return null;
  const data: unknown = Reflect.get(error, "data");
  const nested: unknown = typeof data === "object" && data !== null ? Reflect.get(data, "data") : null;
  return hexData(nested) ?? hexData(data);
}

function findRevertData(error: unknown): Hex | null {
  if (!(error instanceof BaseError)) return revertDataOf(error);
  return revertDataOf(error.walk((inner) => revertDataOf(inner) !== null));
}

function looksLikeRevert(error: unknown): boolean {
  if (!(error instanceof BaseError)) return false;
  return /revert/i.test(error.message);
}

export function revertResult(data: Hex | null): StepResult {
  if (data === null) return { kind: "reverts", name: "reverted without a reason", message: `The call reverted and gave no reason. ${NOTHING_SENT}` };
  try {
    const decoded = decodeErrorResult({ abi: PREFLIGHT_ABI, data });
    const name = decoded.errorName;
    const detail = name === "Error" ? `${REVERT_MESSAGES["Error"] ?? ""} (${decoded.args[0]})` : REVERT_MESSAGES[name] ?? "";
    return { kind: "reverts", name, message: `${detail} ${NOTHING_SENT}`.trim() };
  } catch {
    return { kind: "reverts", name: `unknown error ${data.slice(0, 10)}`, message: `The call reverted with an error Alkawari does not know. ${NOTHING_SENT}` };
  }
}

export function mapPreflightError(error: unknown): StepResult {
  const data = findRevertData(error);
  if (data !== null) return revertResult(data);
  if (looksLikeRevert(error)) return { kind: "reverts", name: "reverted without a reason", message: `The call reverted and gave no reason. ${NOTHING_SENT}` };
  return { kind: "unchecked", message: `Could not reach the network to check this step, so it was not checked. ${NOTHING_SENT}` };
}

async function runStep(client: PreflightClient, tx: CallTx, account: Address, blockNumber: bigint): Promise<StepResult> {
  try {
    await client.call({ ...tx, account, blockNumber });
    return { kind: "passes" };
  } catch (error) {
    return mapPreflightError(error);
  }
}

export async function runPreflight(client: PreflightClient, account: Address, approve: CallTx | null, createRule: CallTx): Promise<PreflightReport> {
  let block: { readonly number: bigint; readonly timestamp: bigint };
  try {
    block = await client.latestBlock();
  } catch {
    const unchecked: StepResult = { kind: "unchecked", message: `Could not read the latest block, so nothing was checked. ${NOTHING_SENT}` };
    return { blockNumber: null, blockTimestamp: null, approve: approve === null ? null : unchecked, createRule: unchecked };
  }
  const [approveResult, createResult] = await Promise.all([
    approve === null ? Promise.resolve(null) : runStep(client, approve, account, block.number),
    runStep(client, createRule, account, block.number),
  ]);
  return { blockNumber: block.number, blockTimestamp: block.timestamp, approve: approveResult, createRule: createResult };
}

export function preflightPasses(report: PreflightReport): boolean {
  return report.createRule.kind === "passes" && (report.approve === null || report.approve.kind === "passes");
}
