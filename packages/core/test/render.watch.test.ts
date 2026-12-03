import { describe, expect, it } from "vitest";
import { getAddress } from "viem";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import type { VerifyContext } from "../src/types.ts";
import { DEMO_NFT, approvalPlan, nftPlan, watchContext } from "./helpers.ts";

function summaryOf(raw: unknown, ctx: VerifyContext = watchContext()): string {
  const result = verifyPlan(raw, ctx);
  if (!result.ok) throw new Error(`refused: ${result.reason}`);
  return result.summary;
}

const BOOK_CONTEXT = watchContext({ userText: "tell me when my apes leave", addressBook: [{ label: "apes", address: getAddress(DEMO_NFT) }] });

describe("W render: watch summaries are plain and never talk about money limits", () => {
  it.each([
    ["an NFT contract typed by the user", nftPlan(), watchContext()],
    ["an NFT contract from the address book", nftPlan({ trigger: { contract: "book:apes" } }), BOOK_CONTEXT],
    ["an approval of at least 2 USDC", approvalPlan(), watchContext()],
    ["an approval of any amount", approvalPlan({ trigger: { minAmount: null } }), watchContext()],
    ["an approval alert with at most 3 runs", approvalPlan({ limits: { maxRuns: 3 } }), watchContext()],
  ] as const)("W render %s", (_name, raw, ctx) => {
    expect(summaryOf(raw, ctx)).toMatchSnapshot();
  });

  it("W render an approval summary reads as the plain sentence", () => {
    expect(summaryOf(approvalPlan()).split("\n")[0]).toBe(
      "When you give anyone approval to spend your USDC on Base Sepolia (≥ 2 USDC), record an alert (sent to your Telegram if your notifier is running). This rule never moves money.",
    );
  });

  it.each([
    ["NFT", nftPlan()],
    ["approval", approvalPlan()],
  ])("W render a %s summary has no per-run, per-day or token-approval sentence", (_name, raw) => {
    const summary = summaryOf(raw);
    expect(summary).not.toMatch(/per run|per UTC day|approve the Alkawari executor|You sign no token approval/);
    expect(summary).toContain("it can't stop or undo it");
  });

  it("W render only a typed NFT contract gets the CONTRACT YOU TYPED warning", () => {
    expect(summaryOf(nftPlan())).toContain(`CONTRACT YOU TYPED: Alkawari only checked that you typed ${DEMO_NFT}.`);
    expect(summaryOf(nftPlan({ trigger: { contract: "book:apes" } }), BOOK_CONTEXT)).not.toContain("CONTRACT YOU TYPED");
  });
});
