import { describe, expect, it } from "vitest";
import { ADDRESS_BOOK_KEY, checkEntry, loadBook, saveBook, type KeyValueStore } from "../src/lib/addressBook.ts";
import { approveMatchesBudget } from "../src/lib/budget.ts";
import { planResponseSchema, type VerifiedResponse } from "../src/lib/planApi.ts";
import { encodeFunctionData, erc20Abi } from "viem";

const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";

function memory(initial: string | null, failures: { readonly get?: boolean; readonly set?: boolean } = {}): KeyValueStore & { saved: string | null } {
  return {
    saved: initial,
    getItem(key) {
      if (failures.get === true) throw new Error("SecurityError");
      return key === ADDRESS_BOOK_KEY ? this.saved : null;
    },
    setItem(_key, value) {
      if (failures.set === true) throw new Error("QuotaExceededError");
      this.saved = value;
    },
  };
}

describe("address book in the browser", () => {
  it("loads an empty book when nothing is saved, and round-trips entries checksummed", () => {
    const store = memory(null);
    expect(loadBook(store)).toEqual({ ok: true, book: [] });
    expect(saveBook(store, [{ label: "savings", address: SAVINGS }])).toBe(true);
    expect(loadBook(store)).toEqual({ ok: true, book: [{ label: "savings", address: SAVINGS }] });
  });

  it.each([
    ["unreadable", "{not json"],
    ["invalid", JSON.stringify([{ label: "x", address: "0x123" }])],
    ["invalid", JSON.stringify([{ label: "x", address: SAVINGS, extra: true }])],
  ])("reports a saved book that is %s instead of using it", (problem, text) => {
    expect(loadBook(memory(text))).toEqual({ ok: false, problem });
  });

  it("reports storage that throws as unavailable, and a failed save as false", () => {
    expect(loadBook(memory(null, { get: true }))).toEqual({ ok: false, problem: "unavailable" });
    expect(saveBook(memory(null, { set: true }), [])).toBe(false);
    expect(loadBook(null)).toEqual({ ok: false, problem: "unavailable" });
  });

  it("refuses empty names, duplicate names (any case) and addresses that aren't 40 hex characters", () => {
    const book = [{ label: "savings", address: SAVINGS }];
    expect(checkEntry(" ", SAVINGS, book).ok).toBe(false);
    expect(checkEntry("Savings", SAVINGS, book).ok).toBe(false);
    expect(checkEntry("mum", "0x1234", book).ok).toBe(false);
    expect(checkEntry("mum", SAVINGS.toLowerCase(), book)).toEqual({ ok: true, entry: { label: "mum", address: SAVINGS } });
  });
});

describe("approve amount equals the summary's approval budget", () => {
  const executor = "0x697ee576c5909c06Cf2326924d31a8b0a2273750";
  const usdc = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";
  const plan = (amount: bigint, spender: `0x${string}` = executor): VerifiedResponse => {
    const parsed = planResponseSchema.parse({
      status: "verified", summary: "s", newAddressWarnings: [], owner: SAVINGS, actionChainId: 84532, actionChainName: "Base Sepolia", executor, now: "1",
      approval: { token: usdc, amount: "6000000000", symbol: "USDC", decimals: 6 },
      approve: { chainId: 84532, to: usdc, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [spender, amount] }) },
      createRule: { chainId: 84532, to: executor, data: "0x78a52267" },
      notes: { limitsSource: { perRun: "default", perDay: "default", expiry: "default", maxRuns: "none" }, approvalDays: "30" },
      aiSaid: null,
      plannerRecord: { status: "recorded" },
    });
    if (parsed.status !== "verified") throw new Error("fixture");
    return parsed;
  };

  it("accepts an approve for exactly the budget, to the executor", () => {
    expect(approveMatchesBudget(plan(6_000_000_000n))).toEqual({ ok: true });
  });

  it("refuses an approve for any other amount or spender", () => {
    expect(approveMatchesBudget(plan(6_000_000_001n)).ok).toBe(false);
    expect(approveMatchesBudget(plan(6_000_000_000n, SAVINGS)).ok).toBe(false);
  });
});
