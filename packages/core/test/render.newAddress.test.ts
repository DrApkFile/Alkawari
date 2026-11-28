import fc from "fast-check";
import { getAddress } from "viem";
import { describe, expect, it } from "vitest";
import { protectedAddresses, TESTNET_REGISTRY } from "../src/registry.ts";
import { verifyPlan } from "../src/verify/verifyPlan.ts";
import { context, fixedPlan, FRIEND, notifyPlan, OWNER, percentPlan, SAVINGS, schedulePlan, STRANGER, type Json } from "./helpers.ts";

const WARNING = "NEW ADDRESS:";
const PROPERTY_RUNS = 500;
const PROTECTED = protectedAddresses(TESTNET_REGISTRY);

function summaryOf(raw: Json, userText: string): string {
  const result = verifyPlan(raw, context({ userText }));
  if (!result.ok) throw new Error(`expected acceptance, got ${result.reason} at ${result.field}`);
  return result.summary;
}

const SNAPSHOTS: readonly [string, Json, string][] = [
  ["a typed new address on a percent rule", percentPlan({ action: { recipient: STRANGER } }), `Send 10% of my pay on Unichain to ${STRANGER}.`],
  ["a typed new address on a schedule", schedulePlan({ action: { recipient: STRANGER } }), `Every day send 5 USDC to ${STRANGER}.`],
  ["a typed address that is in the address book", fixedPlan({ action: { recipient: FRIEND } }), `When paid send 5 USDC to ${FRIEND}.`],
  ["a typed address that is the user's own wallet", schedulePlan({ action: { recipient: OWNER } }), `Every day send 5 USDC to ${OWNER}.`],
];

describe("the summary warns about every recipient that is not in the address book (D33)", () => {
  it.each(SNAPSHOTS)("W01 renders %s", (_label, raw, text) => {
    expect(summaryOf(raw, text)).toMatchSnapshot();
  });

  it("W02 shows a typed new address in full, twice, with a NEW ADDRESS warning on its own line", () => {
    const summary = summaryOf(percentPlan({ action: { recipient: STRANGER } }), `Send 10% to ${STRANGER}.`);
    const warning = summary.split("\n").find((line) => line.startsWith(WARNING));
    expect(warning).toBe(`${WARNING} ${STRANGER} is not in your address book. Alkawari only checked that you typed it; check every character before you approve, because funds sent to it can't be recovered.`);
    expect(summary.split(STRANGER)).toHaveLength(3);
  });

  it("W03 shows the full checksummed address even when the user typed it in lower case", () => {
    const lower = STRANGER.toLowerCase();
    const summary = summaryOf(fixedPlan({ action: { recipient: lower } }), `Send 5 USDC to ${lower}.`);
    expect(summary).toContain(`${WARNING} ${STRANGER} `);
  });

  it("W04 gives no warning for an address-book name, the user's own wallet or an alert", () => {
    expect(summaryOf(fixedPlan({ action: { recipient: "book:friend" } }), "Send 5 USDC to friend.")).not.toContain(WARNING);
    expect(summaryOf(schedulePlan({ action: { recipient: "self" } }), "Every day send 5 USDC to me.")).not.toContain(WARNING);
    expect(summaryOf(notifyPlan(), "Tell me when I am paid.")).not.toContain(WARNING);
  });

  it("W05 names a typed address that is in the address book as that entry, with no warning", () => {
    const result = verifyPlan(fixedPlan({ action: { recipient: FRIEND.toLowerCase() } }), context({ userText: `Pay ${FRIEND.toLowerCase()} 5 USDC.` }));
    if (!result.ok) throw new Error(result.reason);
    expect(result.plan.recipientSource).toEqual({ kind: "address_book", label: "friend" });
    expect(result.summary).toContain(`"friend" from your address book (${FRIEND})`);
    expect(result.summary).not.toContain(WARNING);
  });

  it("W06 warns, with the full address, for any typed address outside the address book", () => {
    const known = new Set([OWNER, FRIEND, SAVINGS].map((address) => address.toLowerCase()));
    const typed = fc.uint8Array({ minLength: 20, maxLength: 20 })
      .map((bytes) => getAddress(`0x${Buffer.from(bytes).toString("hex")}`))
      .filter((address) => !known.has(address.toLowerCase()) && !PROTECTED.has(address.toLowerCase()) && /[1-9a-f]/i.test(address.slice(2)));
    fc.assert(
      fc.property(typed, (address) => {
        const summary = summaryOf(fixedPlan({ action: { recipient: address } }), `Send 5 USDC to ${address} please.`);
        expect(summary).toContain(`${WARNING} ${address} is not in your address book.`);
      }),
      { numRuns: PROPERTY_RUNS },
    );
  });
});
