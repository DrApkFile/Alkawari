import { describe, expect, it } from "vitest";
import { decodeFunctionData, type Address, type Hex } from "viem";
import { encodeCreateRule, TESTNET_LIMITS, verifyPlan } from "@alkawari/core";
import { DEMO_NFT, nftPlan, approvalPlan, V3_BASE_EXECUTOR, watchContext } from "../../packages/core/test/helpers.ts";
import { WATCH_READ_ABI } from "../src/lib/abi.ts";
import { answerOf, isErc721, runWatchPreflight, watchPasses, type WatchClient } from "../src/lib/watchPreflight.ts";

const OWNER: Address = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const TRUE: Hex = `0x${"0".repeat(63)}1`;
const FALSE: Hex = `0x${"0".repeat(64)}`;

function createData(raw: unknown, userText?: string): Hex {
  const result = verifyPlan(raw, watchContext(userText === undefined ? {} : { userText }));
  if (!result.ok) throw new Error(result.reason);
  return encodeCreateRule(result.plan).data;
}

function client(answers: Readonly<Record<string, Hex | Error>>, active = 0n, code: Hex = "0x6080"): WatchClient & { probes: string[] } {
  const probes: string[] = [];
  return {
    probes,
    code: () => Promise.resolve(code),
    call: (_to, data) => {
      const id = decodeFunctionData({ abi: WATCH_READ_ABI, data });
      const key = id.functionName === "supportsInterface" ? id.args[0] : "?";
      probes.push(key);
      const answer = answers[key];
      if (answer instanceof Error) return Promise.reject(answer);
      return Promise.resolve(answer);
    },
    activeWatches: () => Promise.resolve(active),
  };
}

const ERC721 = { "0x01ffc9a7": TRUE, "0xffffffff": FALSE, "0x80ac58cd": TRUE };
const target = (data: Hex) => ({ chainName: "Base Sepolia", executor: V3_BASE_EXECUTOR, owner: OWNER, createRuleData: data });

describe("pre-flight for NFT and approval alerts", () => {
  it("reads one ABI word as yes or no, and anything else as no answer", () => {
    expect(answerOf(TRUE)).toBe("yes");
    expect(answerOf(FALSE)).toBe("no");
    expect(answerOf("0x")).toBe("no_answer");
    expect(answerOf(`0x${"0".repeat(63)}2`)).toBe("no_answer");
    expect(isErc721({ erc165: "yes", invalid: "yes", erc721: "yes" })).toBe(false);
  });

  it("an ERC-721 contract passes the three ERC-165 probes and the limit check", async () => {
    const fake = client(ERC721, TESTNET_LIMITS.MAX_WATCH_RULES_PER_OWNER - 1n);
    const report = await runWatchPreflight(fake, target(createData(nftPlan())));
    expect(report).toEqual({ limit: { kind: "passes" }, nft: { kind: "passes" } });
    expect(fake.probes.sort()).toEqual(["0x01ffc9a7", "0x80ac58cd", "0xffffffff"]);
    expect(watchPasses(report)).toBe(true);
  });

  it("a contract that answers yes to everything is not taken for an NFT", async () => {
    const report = await runWatchPreflight(client({ "0x01ffc9a7": TRUE, "0xffffffff": TRUE, "0x80ac58cd": TRUE }), target(createData(nftPlan())));
    expect(report?.nft).toMatchObject({ kind: "reverts", name: "NotAnNft" });
    expect(watchPasses(report)).toBe(false);
  });

  it("an address with no code is not an NFT contract", async () => {
    const report = await runWatchPreflight(client(ERC721, 0n, "0x"), target(createData(nftPlan())));
    expect(report?.nft).toMatchObject({ kind: "reverts", name: "NotAnNft" });
    expect(report?.nft?.kind === "reverts" && report.nft.message).toContain(DEMO_NFT);
  });

  it("a network failure leaves the NFT check unchecked rather than guessed", async () => {
    const report = await runWatchPreflight(client({ ...ERC721, "0x80ac58cd": new Error("fetch failed") }), target(createData(nftPlan())));
    expect(report?.nft?.kind).toBe("unchecked");
    expect(watchPasses(report)).toBe(false);
  });

  it("a wallet at the alert limit is stopped before signing; an approval alert has no NFT check", async () => {
    const data = createData(approvalPlan(), "Tell me when I approve anyone to spend my USDC on Base.");
    const report = await runWatchPreflight(client(ERC721, TESTNET_LIMITS.MAX_WATCH_RULES_PER_OWNER), target(data));
    expect(report?.nft).toBeNull();
    expect(report?.limit).toMatchObject({ kind: "reverts", name: "WATCH_LIMIT_REACHED" });
  });
});
