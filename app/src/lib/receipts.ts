import { isAddressEqual, parseEventLogs, type Address, type Hex, type TransactionReceipt } from "viem";
import { EXECUTOR_EVENTS_ABI } from "./abi.ts";
import { publicClient } from "./clients.ts";

export const RECEIPT_TIMEOUT_MS = 90_000;

export type TxState =
  | { readonly state: "Confirmed"; readonly hash: Hex; readonly blockNumber: bigint; readonly receipt: TransactionReceipt }
  | { readonly state: "Failed"; readonly hash: Hex; readonly blockNumber: bigint }
  | { readonly state: "UNKNOWN"; readonly hash: Hex };

export async function readReceipt(chainId: number, hash: Hex, timeoutMs: number): Promise<TxState> {
  try {
    const client = publicClient(chainId);
    const mined = await client.getTransactionReceipt({ hash }).catch(() => null);
    const receipt = mined ?? await client.waitForTransactionReceipt({ hash, timeout: timeoutMs });
    return receipt.status === "success"
      ? { state: "Confirmed", hash, blockNumber: receipt.blockNumber, receipt }
      : { state: "Failed", hash, blockNumber: receipt.blockNumber };
  } catch {
    return { state: "UNKNOWN", hash };
  }
}

export function createdRuleId(receipt: TransactionReceipt, executor: Address, owner: Address): bigint | null {
  const created = parseEventLogs({ abi: EXECUTOR_EVENTS_ABI, eventName: "RuleCreated", logs: receipt.logs }).find(
    (log) => isAddressEqual(log.address, executor) && isAddressEqual(log.args.owner, owner),
  );
  return created === undefined ? null : created.args.ruleId;
}
