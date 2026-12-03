import { describe, expect, it } from "vitest";
import { delivery, parseWranglerRows, summarize } from "../hosted-bot-proof/delays.ts";

const TX = `0x${"ab".repeat(32)}`;
const row = (sentAtMs: number, messageId = 7) => ({ event_key: `84532:${TX}:3`, chain_id: 84532, block_number: 100, block_timestamp: 1_795_000_000, sent_at_ms: sentAtMs, message_id: messageId });
const CHAIN = { status: "success", blockNumber: 100n, blockTimestamp: 1_795_000_000n } as const;

describe("hosted bot proof: delivery delay is measured from the chain, not taken on trust", () => {
  it("parses wrangler's --json output and computes the delay from the block time", () => {
    const rows = parseWranglerRows(JSON.stringify([{ results: [row(1_795_000_042_500)], success: true, meta: {} }]));
    expect(delivery(rows[0] ?? row(0), CHAIN)).toMatchObject({ txHash: TX, delaySeconds: 42.5, timestampsAgree: true, delivered: true });
  });

  it("a logged timestamp that disagrees with the chain is excluded from the summary", () => {
    const wrong = delivery(row(1_795_000_010_000), { ...CHAIN, blockTimestamp: 1_795_000_001n });
    const right = delivery(row(1_795_000_030_000), CHAIN);
    expect(wrong.timestampsAgree).toBe(false);
    expect(summarize([wrong, right])).toEqual({ n: 1, minSeconds: 30, medianSeconds: 30, maxSeconds: 30 });
  });

  it("an undeliverable row is not counted, and an empty run has no numbers", () => {
    expect(summarize([delivery(row(1_795_000_010_000, 0), CHAIN)])).toEqual({ n: 0, minSeconds: null, medianSeconds: null, maxSeconds: null });
  });

  it("the median of an even count is the mean of the middle two", () => {
    const items = [10_000, 20_000, 40_000, 80_000].map((ms) => delivery(row(1_795_000_000_000 + ms), CHAIN));
    expect(summarize(items).medianSeconds).toBe(30);
  });
});
