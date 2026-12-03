import { describe, expect, it } from "vitest";
import { addAnnounced, ANNOUNCE_EVENT, FALLBACK_ID, listenForWallets, parseAnnouncement, REQUEST_EVENT, walletChoices, type WalletChoice } from "../src/lib/eip6963.ts";
import { readPreviewFunds, PREVIEW_OWNER } from "../src/lib/preview.ts";

const provider = { request: () => Promise.resolve(null), on: () => undefined, removeListener: () => undefined };
const ICON = "data:image/svg+xml;base64,PHN2Zy8+";

function announcement(uuid: string, name: string, icon = ICON) {
  return { info: { uuid, name, icon, rdns: `com.${name.toLowerCase()}` }, provider };
}

describe("EIP-6963 wallet discovery", () => {
  it("lists announced wallets by name and icon, once each", () => {
    const first = parseAnnouncement(announcement("a", "Rabby"));
    const second = parseAnnouncement(announcement("b", "MetaMask"));
    if (first === null || second === null) throw new Error("not parsed");
    const list = addAnnounced(addAnnounced(addAnnounced([], first), second), first);
    expect(list.map((choice) => [choice.name, choice.icon, choice.fallback])).toEqual([["Rabby", ICON, false], ["MetaMask", ICON, false]]);
  });

  it("drops announcements without a provider or info, and icons that are not data images", () => {
    expect(parseAnnouncement({ info: { uuid: "a", name: "X", icon: ICON, rdns: "x" } })).toBeNull();
    expect(parseAnnouncement({ provider })).toBeNull();
    expect(parseAnnouncement(announcement("a", "X", "https://evil.example/icon.svg"))?.icon).toBeNull();
  });

  it("falls back to window.ethereum only when no wallet announces itself, and marks it as the fallback", () => {
    const announced = [parseAnnouncement(announcement("a", "Rabby"))].filter((choice): choice is WalletChoice => choice !== null);
    expect(walletChoices(announced, provider).map((choice) => choice.name)).toEqual(["Rabby"]);
    expect(walletChoices([], provider)).toMatchObject([{ id: FALLBACK_ID, fallback: true }]);
    expect(walletChoices([], undefined)).toEqual([]);
  });

  it("asks wallets to announce themselves and stops listening when done", () => {
    const target = new EventTarget();
    const seen: string[] = [];
    let requested = 0;
    target.addEventListener(REQUEST_EVENT, () => { requested += 1; });
    const stop = listenForWallets(target, (choice) => { seen.push(choice.name); });
    target.dispatchEvent(Object.assign(new Event(ANNOUNCE_EVENT), { detail: announcement("a", "Rabby") }));
    stop();
    target.dispatchEvent(Object.assign(new Event(ANNOUNCE_EVENT), { detail: announcement("b", "MetaMask") }));
    expect(requested).toBe(1);
    expect(seen).toEqual(["Rabby"]);
  });
});

describe("DEMO preview wallet", () => {
  it("reads the preview wallet's USDC balance and its approval to the executor on the plan's chain", async () => {
    const calls: string[] = [];
    const funds = await readPreviewFunds({
      balanceOf: (token, owner) => { calls.push(`balanceOf ${token} ${owner}`); return Promise.resolve(20_000_000n); },
      allowance: (token, owner, spender) => { calls.push(`allowance ${token} ${owner} ${spender}`); return Promise.resolve(1_000_000_000n); },
    }, 1301, PREVIEW_OWNER);
    expect(funds).toEqual({ token: { symbol: "USDC", decimals: 6 }, balance: 20_000_000n, allowance: 1_000_000_000n });
    expect(calls).toEqual([
      `balanceOf 0x31d0220469e10c4E71834a79b1f276d740d3768F ${PREVIEW_OWNER}`,
      `allowance 0x31d0220469e10c4E71834a79b1f276d740d3768F ${PREVIEW_OWNER} 0x4288d19b5Cd84D69c78D1064F0C84DB95c18651a`,
    ]);
  });
});
