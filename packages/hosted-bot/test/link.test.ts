import { describe, expect, it } from "vitest";
import { privateKeyToAccount } from "viem/accounts";
import { claimCode, linkStatus, startLink, verifyLink } from "../src/link.ts";
import { BOT_LIMITS } from "../src/limits.ts";
import { handleUpdate } from "../src/webhook.ts";
import { memorySql } from "./fakes.ts";

const OWNER = privateKeyToAccount("0x59c6995e998f97a5a0044966f0945389dc9e86dae88c7a8412f4603b6b78690d");
const OTHER = privateKeyToAccount("0x5de4111afa1a4b94908f83103eb1f1706367c2e68ca870fc3fb9a804cdab365a");
const NOW = 1_795_000_000;
const random = (bytes: Uint8Array) => { bytes.fill(7); };
const CHAT = 5_550_001;

async function started(sql = memorySql()) {
  const start = await startLink(sql, { wallet: OWNER.address }, NOW, random);
  if (!start.ok) throw new Error(start.code);
  return { sql, ...start.value };
}

function update(text: string, chatId = CHAT, type = "private") {
  return { update_id: 1, message: { message_id: 1, chat: { id: chatId, type }, text } };
}

describe("H01 the signed message ties the wallet, the code and the expiry", () => {
  it("H01 states the wallet, the code and a ten-minute expiry, and that it is not a transaction", async () => {
    const { code, message, expiresAt } = await started();
    expect(expiresAt).toBe(NOW + BOT_LIMITS.LINK_CODE_TTL_SECONDS);
    expect(message).toContain(`Wallet: ${OWNER.address}`);
    expect(message).toContain(`Code: ${code}`);
    expect(message).toContain("(10 minutes after it was issued)");
    expect(message).toContain("It is not a transaction and moves no funds.");
    expect(code).toMatch(/^[A-Za-z0-9_-]{22}$/);
  });
});

describe("H02 signature verification (EOAs only)", () => {
  it("H02 a valid signature from the wallet returns the bot link with the code", async () => {
    const { sql, code, message } = await started();
    const result = await verifyLink(sql, { code, signature: await OWNER.signMessage({ message }) }, NOW + 1, "alkawari_alerts_bot");
    expect(result).toEqual({ ok: true, value: { botUrl: `https://t.me/alkawari_alerts_bot?start=${code}` } });
  });

  it("H02 a signature from another wallet is refused and names the EOA-only rule", async () => {
    const { sql, code, message } = await started();
    const result = await verifyLink(sql, { code, signature: await OTHER.signMessage({ message }) }, NOW + 1, "bot_name");
    expect(result).toMatchObject({ ok: false, code: "WRONG_SIGNER" });
    expect(!result.ok && result.message).toContain("Smart-contract wallets are not supported.");
  });

  it("H02 an expired code is refused even with a valid signature", async () => {
    const { sql, code, message } = await started();
    const result = await verifyLink(sql, { code, signature: await OWNER.signMessage({ message }) }, NOW + BOT_LIMITS.LINK_CODE_TTL_SECONDS, "bot_name");
    expect(result).toMatchObject({ ok: false, code: "CODE_EXPIRED" });
  });

  it("H02 a replayed code is refused the second time", async () => {
    const { sql, code, message } = await started();
    const signature = await OWNER.signMessage({ message });
    expect((await verifyLink(sql, { code, signature }, NOW + 1, "bot_name")).ok).toBe(true);
    expect(await verifyLink(sql, { code, signature }, NOW + 2, "bot_name")).toMatchObject({ ok: false, code: "CODE_USED" });
  });

  it("H02 a signature over a different message (another expiry) is refused", async () => {
    const { sql, code, message } = await started();
    const forged = message.replace(/Expires: .*/, "Expires: 2099-01-01T00:00:00.000Z");
    expect(await verifyLink(sql, { code, signature: await OWNER.signMessage({ message: forged }) }, NOW + 1, "bot_name")).toMatchObject({ ok: false, code: "WRONG_SIGNER" });
  });
});

describe("H03 the bot links the chat on Start and unlinks on /stop", () => {
  it("H03 Start with a verified code links the chat and replies with the short wallet", async () => {
    const { sql, code, message } = await started();
    await verifyLink(sql, { code, signature: await OWNER.signMessage({ message }) }, NOW + 1, "bot_name");
    const reply = await handleUpdate(sql, update(`/start ${code}`), NOW + 2);
    expect(reply?.text).toBe(`Linked to ${OWNER.address.slice(0, 6)}…${OWNER.address.slice(-4)}. Send /stop to unlink.`);
    expect(await linkStatus(sql, { code }, NOW + 3)).toEqual({ ok: true, value: { state: "linked" } });
    expect(await sql.all("SELECT wallet, chat_id FROM links", [])).toEqual([{ wallet: OWNER.address, chat_id: CHAT }]);
  });

  it("H03 Start with a code that was never signed, or used twice, links nothing", async () => {
    const { sql, code, message } = await started();
    expect(await claimCode(sql, code, CHAT, NOW + 1)).toBeNull();
    await verifyLink(sql, { code, signature: await OWNER.signMessage({ message }) }, NOW + 1, "bot_name");
    expect(await claimCode(sql, code, CHAT, NOW + 2)).toBe(OWNER.address);
    expect((await handleUpdate(sql, update(`/start ${code}`, 999), NOW + 3))?.text).toContain("not valid any more");
    expect(await sql.all("SELECT chat_id FROM links", [])).toEqual([{ chat_id: CHAT }]);
  });

  it("H03 a group chat cannot be linked", async () => {
    const { sql, code } = await started();
    expect((await handleUpdate(sql, update(`/start ${code}`, -100, "group"), NOW + 1))?.text).toContain("private chat");
  });

  it("H03 /stop deletes the link, and a second /stop says nothing changed", async () => {
    const { sql, code, message } = await started();
    await verifyLink(sql, { code, signature: await OWNER.signMessage({ message }) }, NOW + 1, "bot_name");
    await claimCode(sql, code, CHAT, NOW + 2);
    expect((await handleUpdate(sql, update("/stop"), NOW + 3))?.text).toBe("Unlinked. This chat gets no more Alkawari alerts.");
    expect(await sql.all("SELECT * FROM links", [])).toEqual([]);
    expect((await handleUpdate(sql, update("/stop"), NOW + 4))?.text).toBe("No wallet is linked to this chat. Nothing changed.");
  });
});
