import { afterEach, describe, expect, it, vi } from "vitest";
import type { TransactionReceipt } from "viem";
import { publicClient, preflightClient } from "../src/lib/clients.ts";
import { readReceipt } from "../src/lib/receipts.ts";
import { KEY, OWNER, PROXY } from "./logs.ts";

afterEach(() => { vi.restoreAllMocks(); });

describe("A-C03 explicit transaction reads do not wait for a new block notification", () => {
  it("reads a mined receipt even when an older pending observer still has no new block", async () => {
    const client = publicClient(84532);
    const receipt = { status: "success", transactionHash: KEY, blockNumber: 100n } as TransactionReceipt;
    vi.spyOn(client, "getTransactionReceipt").mockResolvedValue(receipt);
    const wait = vi.spyOn(client, "waitForTransactionReceipt").mockRejectedValue(new Error("older observer timed out"));
    expect(await readReceipt(84532, KEY, 5_000)).toMatchObject({ state: "Confirmed", blockNumber: 100n, receipt });
    expect(wait).not.toHaveBeenCalled();
  });

  it("retains UNKNOWN and the submitted hash when neither receipt read succeeds", async () => {
    const client = publicClient(84532);
    vi.spyOn(client, "getTransactionReceipt").mockRejectedValue(new Error("not found"));
    vi.spyOn(client, "waitForTransactionReceipt").mockRejectedValue(new Error("timeout"));
    expect(await readReceipt(84532, KEY, 5_000)).toEqual({ state: "UNKNOWN", hash: KEY });
  });

  it("A-C06 includes the reviewed native-token value in the simulated fee deposit", async () => {
    const call = vi.spyOn(publicClient(84532), "call").mockResolvedValue({ data: "0x" });
    await preflightClient(84532).call({ account: OWNER, to: PROXY, data: "0x1234", value: 5n, blockNumber: 100n });
    expect(call).toHaveBeenCalledWith({ account: OWNER, to: PROXY, data: "0x1234", value: 5n, blockNumber: 100n });
  });
});
