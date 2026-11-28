import { describe, expect, it } from "vitest";
import { BaseError, CallExecutionError, encodeErrorResult, HttpRequestError, parseAbi, RpcRequestError } from "viem";
import { EXECUTOR_ERRORS_ABI } from "../src/lib/abi.ts";
import { mapPreflightError, preflightPasses, runPreflight, type PreflightClient } from "../src/lib/preflight.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const EXECUTOR = "0x697ee576c5909c06Cf2326924d31a8b0a2273750";
const USDC = "0x036CbD53842c5426634e7929541eC2318f3dCF7e";

function revertData(errorName: "CapacityReached" | "LimitAboveMax" | "LoopRisk"): `0x${string}` {
  return encodeErrorResult({ abi: EXECUTOR_ERRORS_ABI, errorName });
}

function nodeRevert(data: `0x${string}`): Error {
  const rpc = new RpcRequestError({ body: {}, url: "https://sepolia.base.org", error: { code: 3, message: "execution reverted", data } });
  return new CallExecutionError(rpc, { account: OWNER, to: EXECUTOR });
}

describe("pre-flight error mapping", () => {
  it("names CapacityReached from a node's execution-reverted error", () => {
    const result = mapPreflightError(nodeRevert(revertData("CapacityReached")));
    expect(result).toMatchObject({ kind: "reverts", name: "CapacityReached" });
    if (result.kind !== "reverts") throw new Error("expected a revert");
    expect(result.message).toContain("Cancel an old rule");
    expect(result.message).toContain("Nothing was sent");
  });

  it.each(["LimitAboveMax", "LoopRisk"] as const)("names %s by its custom error", (name) => {
    expect(mapPreflightError(nodeRevert(revertData(name)))).toMatchObject({ kind: "reverts", name });
  });

  it("finds revert data nested as { data: { data } } in the error chain", () => {
    const inner = Object.assign(new Error("reverted"), { data: { data: revertData("CapacityReached") } });
    expect(mapPreflightError(new BaseError("execution reverted", { cause: inner }))).toMatchObject({ kind: "reverts", name: "CapacityReached" });
  });

  it("decodes a token's Error(string) revert and keeps its reason", () => {
    const data = encodeErrorResult({ abi: parseAbi(["error Error(string message)"]), errorName: "Error", args: ["FiatToken: approve from the zero address"] });
    const result = mapPreflightError(nodeRevert(data));
    expect(result).toMatchObject({ kind: "reverts", name: "Error" });
    if (result.kind !== "reverts") throw new Error("expected a revert");
    expect(result.message).toContain("FiatToken: approve from the zero address");
  });

  it("reports an unknown selector as unknown, with the selector, instead of guessing a name", () => {
    expect(mapPreflightError(nodeRevert("0xdeadbeef"))).toMatchObject({ kind: "reverts", name: "unknown error 0xdeadbeef" });
  });

  it("reports a revert without data as a revert without a reason", () => {
    expect(mapPreflightError(new BaseError("execution reverted"))).toMatchObject({ kind: "reverts", name: "reverted without a reason" });
  });

  it("treats a network failure as not checked, never as a pass", () => {
    const error = new HttpRequestError({ url: "https://sepolia.base.org", status: 503, details: "Service Unavailable" });
    expect(mapPreflightError(error)).toMatchObject({ kind: "unchecked" });
  });
});

describe("pre-flight run", () => {
  const approve = { to: USDC, data: "0x095ea7b3" } as const;
  const create = { to: EXECUTOR, data: "0x78a52267" } as const;

  function client(fail: { readonly block?: boolean; readonly to?: string }): PreflightClient & { readonly calls: unknown[] } {
    const calls: unknown[] = [];
    return {
      calls,
      latestBlock: () => (fail.block === true ? Promise.reject(new Error("rpc down")) : Promise.resolve({ number: 100n, timestamp: 1_795_830_000n })),
      call: (tx) => {
        calls.push(tx);
        return tx.to === fail.to ? Promise.reject(nodeRevert(revertData("CapacityReached"))) : Promise.resolve({ data: "0x" });
      },
    };
  }

  it("simulates both transactions from the connected wallet at the latest block", async () => {
    const fakeClient = client({});
    const report = await runPreflight(fakeClient, OWNER, approve, create);
    expect(preflightPasses(report)).toBe(true);
    expect(report.blockTimestamp).toBe(1_795_830_000n);
    expect(fakeClient.calls).toEqual([
      { ...approve, account: OWNER, blockNumber: 100n },
      { ...create, account: OWNER, blockNumber: 100n },
    ]);
  });

  it("blocks signing when createRule would revert, and names the revert", async () => {
    const report = await runPreflight(client({ to: EXECUTOR }), OWNER, approve, create);
    expect(preflightPasses(report)).toBe(false);
    expect(report.createRule).toMatchObject({ kind: "reverts", name: "CapacityReached" });
    expect(report.approve).toMatchObject({ kind: "passes" });
  });

  it("checks nothing and blocks signing when the latest block can't be read", async () => {
    const report = await runPreflight(client({ block: true }), OWNER, approve, create);
    expect(report.blockNumber).toBeNull();
    expect(report.createRule.kind).toBe("unchecked");
    expect(preflightPasses(report)).toBe(false);
  });

  it("skips the approve step for a rule that moves no funds", async () => {
    const report = await runPreflight(client({}), OWNER, null, create);
    expect(report.approve).toBeNull();
    expect(preflightPasses(report)).toBe(true);
  });
});
