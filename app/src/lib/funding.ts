import { ActionKind, APPROVAL_BUDGET_MAX_DAYS, type ChainRule } from "@alkawari/core";
import { decodeFunctionData, encodeFunctionData, erc20Abi, isAddressEqual, maxUint256, parseAbi, parseEventLogs, parseUnits, type Address, type TransactionReceipt } from "viem";
import { UTC_DAY_SECONDS } from "./ruleHealth.ts";
import type { PendingWalletCall } from "./walletCallStore.ts";
import type { TxRequest } from "./wallet.ts";

const DEPOSIT_ABI = parseAbi(["function depositTo(address recipient) payable"]);
const DECIMAL = /^(0|[1-9]\d*)(\.\d+)?$/;

export function allowanceBudget(rule: ChainRule, now: bigint): bigint {
  if (rule.cancelled || rule.expiresAt <= now || rule.actionKind === ActionKind.NOTIFY) return 0n;
  const days = (rule.expiresAt - now + UTC_DAY_SECONDS - 1n) / UTC_DAY_SECONDS;
  return rule.perDay * (days < APPROVAL_BUDGET_MAX_DAYS ? days : APPROVAL_BUDGET_MAX_DAYS);
}

export function fundingAmount(text: string, decimals: number): bigint | null {
  const clean = text.trim();
  if (!DECIMAL.test(clean)) return null;
  const fraction = clean.split(".")[1];
  if (fraction !== undefined && fraction.length > decimals) return null;
  try {
    const amount = parseUnits(clean, decimals);
    return amount <= maxUint256 ? amount : null;
  } catch {
    return null;
  }
}

export function allowanceCall(chainId: number, token: Address, executor: Address, amount: bigint): TxRequest {
  if (amount < 0n || amount > maxUint256) throw new Error("Invalid allowance");
  return { chainId, to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [executor, amount] }) };
}

export function feeDepositCall(chainId: number, provider: Address, beneficiary: Address, amount: bigint): TxRequest {
  if (amount <= 0n || amount > maxUint256) throw new Error("Invalid fee deposit");
  return { chainId, to: provider, value: amount, data: encodeFunctionData({ abi: DEPOSIT_ABI, functionName: "depositTo", args: [beneficiary] }) };
}

export function confirmsAllowance(receipt: TransactionReceipt, call: PendingWalletCall): boolean {
  const decoded = decodeFunctionData({ abi: erc20Abi, data: call.data });
  if (decoded.functionName !== "approve") return false;
  const [spender, amount] = decoded.args;
  return parseEventLogs({ abi: erc20Abi, eventName: "Approval", logs: receipt.logs, strict: true }).some((log) => isAddressEqual(log.address, call.to) && isAddressEqual(log.args.owner, call.account) && isAddressEqual(log.args.spender, spender) && log.args.value === amount);
}

export function confirmsFeeDeposit(receipt: TransactionReceipt, call: PendingWalletCall): boolean {
  decodeFunctionData({ abi: DEPOSIT_ABI, data: call.data });
  return receipt.status === "success" && BigInt(call.value) > 0n;
}
