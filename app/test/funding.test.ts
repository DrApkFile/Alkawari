import { describe, expect, it } from "vitest";
import { decodeFunctionData, encodeAbiParameters, encodeEventTopics, erc20Abi, parseAbi, type TransactionReceipt } from "viem";
import { ActionKind } from "@alkawari/core";
import { allowanceBudget, allowanceCall, confirmsAllowance, feeDepositCall, fundingAmount } from "../src/lib/funding.ts";
import { pendingWalletCall, readWalletCalls, saveWalletCall, WALLET_CALLS_KEY } from "../src/lib/walletCallStore.ts";
import type { KeyValueStore } from "../src/lib/addressBook.ts";
import { STORED_RULE } from "./ruleFixture.ts";
import { EXECUTOR, OWNER, PROXY, KEY } from "./logs.ts";

const TOKEN = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
function storage(): KeyValueStore {
  const entries = new Map<string, string>();
  return { getItem: (key) => entries.get(key) ?? null, setItem: (key, value) => { entries.set(key, value); } };
}

describe("A-C06 explicit funding calls stay bounded and target the reviewed account", () => {
  it("bounds an allowance by the remaining term and the approval horizon, with none for stopped or alert-only rules", () => {
    expect(allowanceBudget({ ...STORED_RULE, expiresAt: 100n + 86400n * 40n }, 100n)).toBe(60_000_000n);
    expect(allowanceBudget({ ...STORED_RULE, expiresAt: 101n }, 100n)).toBe(2_000_000n);
    expect(allowanceBudget(STORED_RULE, 2_000n)).toBe(0n);
    expect(allowanceBudget({ ...STORED_RULE, actionKind: ActionKind.NOTIFY }, 100n)).toBe(0n);
  });

  it("rejects exponent notation, excessive precision and negative amounts instead of rounding a funding instruction", () => {
    expect(fundingAmount("0.001", 18)).toBe(1_000_000_000_000_000n);
    expect(fundingAmount("0", 6)).toBe(0n);
    for (const input of ["1e3", "-1", "0.0000001", "01", ".1"]) expect(fundingAmount(input, 6)).toBeNull();
  });

  it("prepares approval on the token and fee credit on the service provider, never a token transfer to an operator", () => {
    const approve = allowanceCall(84532, TOKEN, EXECUTOR, 2_000_000n);
    expect(approve.to).toBe(TOKEN);
    expect(decodeFunctionData({ abi: erc20Abi, data: approve.data })).toEqual({ functionName: "approve", args: [EXECUTOR, 2_000_000n] });
    const fee = feeDepositCall(84532, PROXY, EXECUTOR, 5n);
    expect(fee.to).toBe(PROXY);
    expect(fee.value).toBe(5n);
    expect(decodeFunctionData({ abi: parseAbi(["function depositTo(address) payable"]), data: fee.data })).toEqual({ functionName: "depositTo", args: [EXECUTOR] });
  });

  it("does not confirm approval without the exact owner, spender, token and approved amount", () => {
    const call = pendingWalletCall("approve", "Set allowance", OWNER, KEY, allowanceCall(84532, TOKEN, EXECUTOR, 2_000_000n));
    function receipt(amount: bigint, owner = OWNER, spender = EXECUTOR): TransactionReceipt {
      const log = { address: TOKEN, topics: encodeEventTopics({ abi: erc20Abi, eventName: "Approval", args: { owner, spender } }), data: encodeAbiParameters([{ type: "uint256" }], [amount]) };
      return { status: "success", logs: [log] } as unknown as TransactionReceipt;
    }
    expect(confirmsAllowance(receipt(2_000_000n), call)).toBe(true);
    expect(confirmsAllowance(receipt(1_000_000n), call)).toBe(false);
    expect(confirmsAllowance(receipt(2_000_000n, PROXY), call)).toBe(false);
    expect(confirmsAllowance(receipt(2_000_000n, OWNER, PROXY), call)).toBe(false);
  });
});

describe("A-C07 funding transactions remain identifiable after reload", () => {
  it("stores exact calldata and native value, keeps other scopes intact, and clears only a verified scope", () => {
    const store = storage();
    const call = pendingWalletCall("fees", "Deposit fee credit", OWNER, KEY, feeDepositCall(84532, PROXY, EXECUTOR, 5n));
    expect(saveWalletCall(store, "fees", call)).toBe(true);
    expect(readWalletCalls(store)).toEqual({ ok: true, calls: [call] });
    const second = { ...call, scope: "other" };
    expect(saveWalletCall(store, "other", second)).toBe(true);
    expect(saveWalletCall(store, "fees", null)).toBe(true);
    expect(readWalletCalls(store)).toEqual({ ok: true, calls: [second] });
  });

  it("preserves an unreadable journal instead of erasing a potentially pending transfer", () => {
    const store = storage();
    store.setItem(WALLET_CALLS_KEY, "invalid");
    expect(readWalletCalls(store)).toEqual({ ok: false });
    expect(saveWalletCall(store, "fees", null)).toBe(false);
    expect(store.getItem(WALLET_CALLS_KEY)).toBe("invalid");
  });
});
