import { describe, expect, it } from "vitest";
import { TESTNET_REGISTRY, TriggerKind } from "@alkawari/core";
import { readConfig, redact } from "../src/config.ts";
import { decodeLogs } from "../src/events.ts";
import { waitForCode, LINK_WAIT_MS } from "../src/link.ts";
import { messageFor, reasonText } from "../src/messages.ts";
import { telegramApi, type FetchLike } from "../src/telegram.ts";
import { BASE, CHAINS, CHAT, EXECUTOR, executorLog, failureLog, fakeTelegram, KEY, NFT, onTriggerPayload, onWatchPayload, ORIGIN, OWNER, PROXY, SPENDER, STRANGER, TOKEN, USDC } from "./fakes.ts";

const VIEW = CHAINS[BASE];
const NFT_RULE = { owner: OWNER, triggerKind: TriggerKind.NFT_SENT, actionToken: USDC, recipient: OWNER, triggerContract: NFT };

describe("N04 reading the executor's and the proxy's logs", () => {
  it("N04 decodes Watched and both callback entries, and drops another target's failure", () => {
    const events = decodeLogs([
      executorLog("Watched", { ruleId: 2n, triggerKey: KEY, counterparty: STRANGER, value: 42n, originTx: ORIGIN }, 5n),
      failureLog(EXECUTOR, onWatchPayload(2n), 6n),
      failureLog(EXECUTOR, onTriggerPayload(1n), 7n),
      failureLog(STRANGER, onTriggerPayload(1n), 8n),
    ], BASE, EXECUTOR, PROXY);
    expect(events.map((event) => [event.kind, event.ruleId])).toEqual([["Watched", 2n], ["CallbackFailure", 2n], ["CallbackFailure", 1n]]);
    expect(events.flatMap((event) => (event.kind === "CallbackFailure" ? [event.entry] : []))).toEqual(["onWatch", "onTrigger"]);
  });
});

describe("N05 messages are plain and built by code", () => {
  it("N05 an NFT that left the wallet names the token number, the receiver and the origin transaction", () => {
    const [event] = decodeLogs([executorLog("Watched", { ruleId: 2n, triggerKey: KEY, counterparty: STRANGER, value: 42n, originTx: ORIGIN }, 5n)], BASE, EXECUTOR, PROXY);
    if (event === undefined) throw new Error("no event");
    expect(messageFor(event, NFT_RULE, VIEW, TESTNET_REGISTRY)).toBe(`Alkawari rule 2 on Base Sepolia: NFT #42 left your wallet to ${STRANGER}. Nothing moved.\nTransaction: https://sepolia.basescan.org/tx/${ORIGIN}`);
  });

  it("N05 an executed rule names the amount in token units and the recipient", () => {
    const [event] = decodeLogs([executorLog("RuleExecuted", { ruleId: 1n, triggerKey: KEY, amount: 1_000_000n }, 5n)], BASE, EXECUTOR, PROXY);
    if (event === undefined) throw new Error("no event");
    expect(messageFor(event, { ...NFT_RULE, triggerKind: TriggerKind.TOKEN_RECEIVED, recipient: SPENDER }, VIEW, TESTNET_REGISTRY)).toContain(`sent 1 USDC to ${SPENDER}.`);
  });

  it("N05 refusal reasons are named; an unknown number says so", () => {
    expect(reasonText(8)).toBe("DAILY_CAP (the per-day limit is reached)");
    expect(reasonText(99)).toBe("unknown reason 99");
  });
});

describe("N06 Telegram with a mocked API; the token never appears in errors", () => {
  it("N06 a network error is reported without the bot token", async () => {
    const fetcher: FetchLike = (url) => Promise.reject(new Error(`connect ECONNREFUSED ${url}`));
    const result = await telegramApi(TOKEN, fetcher).sendMessage(CHAT, "hi");
    expect(result.kind).toBe("failed");
    expect(JSON.stringify(result)).not.toContain(TOKEN);
    expect(JSON.stringify(result)).toContain("<bot token>");
  });

  it("N06 a 429 with retry_after is passed back as a wait, and plain text goes out with no parse_mode", async () => {
    const bodies: string[] = [];
    const fetcher: FetchLike = (_url, init) => {
      bodies.push(init.body);
      return Promise.resolve({ status: 429, json: () => Promise.resolve({ ok: false, error_code: 429, parameters: { retry_after: 7 } }) });
    };
    expect(await telegramApi(TOKEN, fetcher).sendMessage(CHAT, "hi")).toEqual({ kind: "retry_after", seconds: 7 });
    expect(JSON.parse(bodies[0] ?? "{}")).toEqual({ chat_id: CHAT, text: "hi", link_preview_options: { is_disabled: true } });
  });

  it("N06 configuration problems name the variable, never its value", () => {
    const read = readConfig({ TELEGRAM_BOT_TOKEN: "not-a-token-secret-value", WATCH_OWNER: "savings" }, 84532, 1301);
    expect(read.ok).toBe(false);
    expect(JSON.stringify(read)).not.toContain("not-a-token-secret-value");
    expect(redact(`https://api.telegram.org/bot${TOKEN}/x`, TOKEN)).toBe("https://api.telegram.org/bot<bot token>/x");
  });
});

describe("N07 linking the chat through getUpdates", () => {
  it("N07 only the chat that sends the one-time code is linked", async () => {
    const api = fakeTelegram([], [[{ updateId: 1, chatId: 777, text: "hello" }], [{ updateId: 2, chatId: CHAT, text: " 123456 " }]]);
    let now = 0;
    expect(await waitForCode({ api, nowMs: () => (now += 1), code: "123456" })).toEqual({ ok: true, chatId: CHAT });
  });

  it("N07 no code within the wait links nothing", async () => {
    let now = 0;
    const result = await waitForCode({ api: fakeTelegram(), nowMs: () => (now += LINK_WAIT_MS / 2), code: "123456" });
    expect(result.ok).toBe(false);
  });
});
