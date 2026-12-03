import { readFileSync } from "node:fs";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import type { Address, Hex, Log } from "viem";
import { TESTNET_REGISTRY, type DeploymentChain } from "@alkawari/core";
import { telegramApi } from "@alkawari/notifier/telegram";
import { ruleIdOfCall, ruleViewResult, type ViewFixture } from "../../core/test/alertLogs.ts";
import type { ScanDeps } from "../src/chunk.ts";
import type { BotConfig } from "../src/config.ts";
import { BOT_LIMITS } from "../src/limits.ts";
import { jsonRpc, type FetchJson } from "../src/rpc.ts";
import { Budget, countedSql, type Sql } from "../src/sql.ts";

export const TOKEN = "1234567890:AAbbCCddEEffGGhhIIjjKKllMMnnOOppQQr";
export const SECRET = "webhook_secret_for_tests_only_0123456789";
export const ORIGIN = "https://alkawari.example";
export const BASE = 84532;
export const EXECUTOR: Address = "0x9cA7A8D95ccd2673e080Ba1b68D90C153b34b487";
export const PROXY: Address = "0x476F44b11F5C942c58f4c8E3d0300E5710743585";
export const CHAIN: DeploymentChain = { chainId: BASE, executor: EXECUTOR, engine: EXECUTOR, callbackProxy: PROXY, deployBlock: 1n };
export const VIEWS = { [BASE]: { name: "Base Sepolia", explorer: "https://sepolia.basescan.org" } };

export function memorySql(): Sql {
  const db = new DatabaseSync(":memory:");
  db.exec(readFileSync(new URL("../schema.sql", import.meta.url), "utf8"));
  const values = (params: readonly (string | number | null)[]): SQLInputValue[] => [...params];
  return {
    all: (sql, params) => Promise.resolve(db.prepare(sql).all(...values(params)).map((row) => ({ ...row }))),
    batch: (statements) => {
      db.exec("BEGIN");
      try {
        for (const statement of statements) db.prepare(statement.sql).run(...values(statement.params));
        db.exec("COMMIT");
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
      return Promise.resolve();
    },
  };
}

export function config(overrides: Partial<BotConfig> = {}): BotConfig {
  return {
    botToken: TOKEN, webhookSecret: SECRET, ipSalt: "salt_for_tests_only_0123456789abcdef", botUsername: "alkawari_alerts_bot", appOrigin: ORIGIN,
    deploymentId: 3, deployment: null, rpcUrls: { [BASE]: ["https://rpc.test/base"] }, ...overrides,
  };
}

const hexOf = (value: bigint | number): Hex => `0x${value.toString(16)}`;

function rawLog(log: Log, withTimestamp: boolean) {
  return {
    address: log.address, topics: log.topics, data: log.data, blockNumber: hexOf(log.blockNumber ?? 0n), transactionHash: log.transactionHash, logIndex: hexOf(log.logIndex ?? 0),
    blockHash: log.blockHash, transactionIndex: hexOf(log.transactionIndex ?? 0), removed: false, ...(withTimestamp ? { blockTimestamp: hexOf(1_795_000_000n + (log.blockNumber ?? 0n)) } : {}),
  };
}

export interface ChainFake {
  latest: bigint;
  logs: Log[];
  rules: Record<string, ViewFixture>;
  calls: string[];
  withTimestamps: boolean;
  limitedUrls: string[];
}

export function chainFake(): ChainFake {
  return { latest: 1_000n, logs: [], rules: {}, calls: [], withTimestamps: true, limitedUrls: [] };
}

function rpcFetch(chain: ChainFake): FetchJson {
  return (url, init) => {
    if (chain.limitedUrls.includes(url)) return Promise.resolve({ status: 429, json: () => Promise.resolve({ error: "rate limited" }) });
    const request = JSON.parse(init.body) as { method: string; params: [Record<string, string>, ...unknown[]] };
    chain.calls.push(request.method);
    const reply = (result: unknown) => Promise.resolve({ status: 200, json: () => Promise.resolve({ jsonrpc: "2.0", id: 1, result }) });
    if (request.method === "eth_blockNumber") return reply(hexOf(chain.latest));
    const first: unknown = request.params[0];
    if (request.method === "eth_getBlockByNumber") return reply({ timestamp: hexOf(1_795_000_000n + (typeof first === "string" ? BigInt(first) : 0n)) });
    const filter = request.params[0];
    if (request.method === "eth_call") {
      const rule = chain.rules[ruleIdOfCall(filter["data"] as Hex).toString()];
      return rule === undefined ? Promise.resolve({ status: 200, json: () => Promise.resolve({ jsonrpc: "2.0", id: 1, error: { code: 3, message: "execution reverted" } }) }) : reply(ruleViewResult(rule));
    }
    const from = BigInt(filter["fromBlock"] ?? "0x0");
    const to = BigInt(filter["toBlock"] ?? "0x0");
    const address = (filter["address"] ?? "").toLowerCase();
    return reply(chain.logs.filter((log) => log.address.toLowerCase() === address && (log.blockNumber ?? 0n) >= from && (log.blockNumber ?? 0n) <= to).map((log) => rawLog(log, chain.withTimestamps)));
  };
}

export interface TelegramFake {
  readonly sent: { chatId: number; text: string }[];
  readonly replies: ({ status: number; body: unknown } | undefined)[];
}

export function telegramFake(): TelegramFake {
  return { sent: [], replies: [] };
}

export function scanDeps(sql: Sql, chain: ChainFake, telegram: TelegramFake, nowMs = 1_795_000_500_000): ScanDeps & { readonly budget: Budget } {
  const budget = new Budget(BOT_LIMITS.CRON_SUBREQUEST_BUDGET);
  let messageId = 100;
  const api = telegramApi(TOKEN, (_url, init) => {
    const body = JSON.parse(init.body) as { chat_id: number; text: string };
    const planned = telegram.replies.shift();
    if (planned !== undefined) return Promise.resolve({ status: planned.status, json: () => Promise.resolve(planned.body) });
    telegram.sent.push({ chatId: body.chat_id, text: body.text });
    messageId += 1;
    return Promise.resolve({ status: 200, json: () => Promise.resolve({ ok: true, result: { message_id: messageId } }) });
  });
  return { sql: countedSql(sql, budget), rpc: jsonRpc({ [BASE]: ["https://rpc.test/base", "https://rpc.test/fallback"] }, rpcFetch(chain), budget), telegram: api, budget, registry: TESTNET_REGISTRY, abi: "v3", views: VIEWS, nowMs: () => nowMs, sends: { count: 0 } };
}
