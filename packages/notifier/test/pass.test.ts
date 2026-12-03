import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { RefusalReason, TESTNET_REGISTRY, TriggerKind } from "@alkawari/core";
import type { Log } from "viem";
import { runPass, type PassDeps } from "../src/pass.ts";
import { emptyState, loadState, saveState, type NotifierState } from "../src/state.ts";
import type { SendResult } from "../src/telegram.ts";
import { BASE, CHAINS, CHAT, DEPLOYMENT, EXECUTOR, executorLog, failureLog, fakeChain, fakeReader, fakeTelegram, KEY, NFT, onWatchPayload, ORIGIN, OWNER, SPENDER, STRANGER, USDC } from "./fakes.ts";

const RULES = {
  "1": { owner: OWNER, triggerKind: TriggerKind.APPROVAL_GIVEN, triggerContract: USDC },
  "2": { owner: OWNER, triggerKind: TriggerKind.NFT_SENT, triggerContract: NFT },
  "9": { owner: STRANGER, triggerKind: TriggerKind.NFT_SENT, triggerContract: NFT },
};

function logs(): Log[] {
  return [
    executorLog("Watched", { ruleId: 1n, triggerKey: KEY, counterparty: SPENDER, value: 2_500_000n, originTx: ORIGIN }, 110n),
    executorLog("Watched", { ruleId: 9n, triggerKey: KEY, counterparty: SPENDER, value: 1n, originTx: ORIGIN }, 111n),
    executorLog("RuleRefused", { ruleId: 2n, triggerKey: KEY, reason: RefusalReason.WRONG_ENTRY }, 112n),
    failureLog(EXECUTOR, onWatchPayload(2n), 113n),
  ];
}

function setup(replies: SendResult[] = []) {
  const dir = mkdtempSync(join(tmpdir(), "notifier-"));
  const path = join(dir, "state.json");
  const api = fakeTelegram(replies);
  const lines: string[] = [];
  const waits: number[] = [];
  const deps = (chainLogs: readonly Log[], latest = 202n): PassDeps => ({
    source: fakeChain(latest, chainLogs), reader: fakeReader(RULES), api, chatId: CHAT, owner: OWNER, deployment: DEPLOYMENT, registry: TESTNET_REGISTRY, chains: CHAINS,
    save: (state: NotifierState) => { saveState(path, state); }, sleep: (ms: number) => { waits.push(ms); return Promise.resolve(); }, log: (line: string) => { lines.push(line); },
  });
  return { path, api, lines, waits, deps };
}

describe("N01 a pass sends one plain message per event of the owner's rules", () => {
  it("N01 sends the approval alert, the refusal by name and the onWatch callback failure, and skips a stranger's rule", async () => {
    const { api, deps } = setup();
    await runPass(deps(logs()), emptyState(3, OWNER), { [BASE]: 100n });
    expect(api.sent.map((message) => message.chatId)).toEqual([CHAT, CHAT, CHAT]);
    expect(api.sent.map((message) => message.text)).toEqual([
      `Alkawari rule 1 on Base Sepolia: you approved ${SPENDER} to spend 2.5 USDC of your USDC. Nothing moved.\nTransaction: https://sepolia.basescan.org/tx/${ORIGIN}`,
      expect.stringContaining("Alkawari rule 2 on Base Sepolia: refused a run: WRONG_ENTRY (the callback did not match the rule's kind). Nothing moved.\nTransaction: https://sepolia.basescan.org/tx/0x"),
      expect.stringContaining("Alkawari rule 2 on Base Sepolia: the onWatch callback failed at the proxy (CallbackFailure). Nothing moved."),
    ]);
  });

  it("N01 the first run without a start block begins at the latest block and sends no history", async () => {
    const { api, deps } = setup();
    const result = await runPass(deps(logs()), emptyState(3, OWNER), {});
    expect(api.sent).toEqual([]);
    expect(result.state.cursor[String(BASE)]).toBe("200");
  });
});

describe("N02 never twice after a restart", () => {
  it("N02 a restarted notifier reading the saved state sends nothing it already sent", async () => {
    const { api, deps, path } = setup();
    const chainLogs = logs();
    await runPass(deps(chainLogs), emptyState(3, OWNER), { [BASE]: 100n });
    const restarted = loadState(path, 3, OWNER);
    restarted.cursor[String(BASE)] = "100";
    await runPass(deps(chainLogs), restarted, {});
    expect(api.sent).toHaveLength(3);
  });

  it("N02 the saved state holds event keys and block numbers, never the bot token or the chat ID", async () => {
    const { deps, path } = setup();
    await runPass(deps(logs()), emptyState(3, OWNER), { [BASE]: 100n });
    const saved = readFileSync(path, "utf8");
    expect(saved).not.toContain(String(CHAT));
    expect(Object.keys(loadState(path, 3, OWNER).sent)).toHaveLength(3);
  });

  it("N02 a state file for another deployment or wallet is refused, not reused", async () => {
    const { deps, path } = setup();
    await runPass(deps(logs()), emptyState(3, OWNER), { [BASE]: 100n });
    expect(() => loadState(path, 2, OWNER)).toThrow(/deployment 3/);
    expect(() => loadState(path, 3, STRANGER)).toThrow(/move it away/);
  });
});

describe("N03 Telegram failures keep the cursor before the unsent event", () => {
  it("N03 a 429 waits retry_after seconds and sends that message", async () => {
    const { api, deps, waits } = setup([{ kind: "retry_after", seconds: 3 }]);
    await runPass(deps(logs()), emptyState(3, OWNER), { [BASE]: 100n });
    expect(waits).toEqual([3_000]);
    expect(api.sent).toHaveLength(3);
  });

  it("N03 a refused send stops the chain's pass, leaves the cursor and sends the rest next pass", async () => {
    const { api, deps } = setup([{ kind: "sent", messageId: 1 }, { kind: "failed", error: "Telegram refused the message: HTTP 400", status: 400 }]);
    const state = emptyState(3, OWNER);
    const chainLogs = logs();
    const first = await runPass(deps(chainLogs), state, { [BASE]: 100n });
    expect(first.errors).toEqual([expect.stringContaining("Base Sepolia: stopped at 84532:")]);
    expect(state.cursor[String(BASE)]).toBe("99");
    await runPass(deps(chainLogs), state, {});
    expect(api.sent.map((message) => message.text.split(":")[0])).toEqual(["Alkawari rule 1 on Base Sepolia", "Alkawari rule 2 on Base Sepolia", "Alkawari rule 2 on Base Sepolia"]);
  });
});
