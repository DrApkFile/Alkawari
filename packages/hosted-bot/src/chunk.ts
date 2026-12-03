import { getAddress, pad, toEventSelector } from "viem";
import { alertEventKey, alertMessage, decodeAlertLogs, PROXY_FAILURE_ABI, type AlertEvent, type ChainView, type DeploymentChain, type Registry, type RuleAbi } from "@alkawari/core";
import type { TelegramApi } from "@alkawari/notifier/telegram";
import { BOT_LIMITS } from "./limits.ts";
import { alreadySent, chatsOf, knownRules } from "./rules.ts";
import type { Rpc } from "./rpc.ts";
import type { Budget, Sql, Statement } from "./sql.ts";

export const RESERVE = 2;
const FAILURE_TOPIC = toEventSelector(PROXY_FAILURE_ABI[0]);
const UNDELIVERABLE = new Set([400, 403]);

export interface ScanDeps {
  readonly sql: Sql;
  readonly rpc: Rpc;
  readonly telegram: TelegramApi;
  readonly budget: Budget;
  readonly registry: Registry;
  readonly abi: RuleAbi;
  readonly views: Readonly<Record<number, ChainView>>;
  readonly nowMs: () => number;
  readonly sends: { count: number };
}

export interface ChunkResult {
  readonly complete: boolean;
  readonly statements: readonly Statement[];
  readonly problem: string | null;
}

function sentStatement(event: AlertEvent, blockTimestamp: bigint, sentAtMs: number, messageId: number): Statement {
  return {
    sql: "INSERT OR IGNORE INTO sent (event_key, chain_id, block_number, block_timestamp, sent_at_ms, message_id) VALUES (?, ?, ?, ?, ?, ?)",
    params: [alertEventKey(event.chainId, event.txHash, event.logIndex), event.chainId, Number(event.blockNumber), Number(blockTimestamp), sentAtMs, messageId],
  };
}

export async function scanChunk(deps: ScanDeps, chain: DeploymentChain, from: bigint, to: bigint): Promise<ChunkResult> {
  const executorLogs = await deps.rpc.logs(chain.chainId, chain.executor, [], from, to);
  const proxyLogs = await deps.rpc.logs(chain.chainId, chain.callbackProxy, [FAILURE_TOPIC, pad(chain.executor)], from, to);
  const timestamps = new Map([...executorLogs.timestamps, ...proxyLogs.timestamps]);
  const events = decodeAlertLogs([...executorLogs.logs, ...proxyLogs.logs], chain.chainId, chain.executor, chain.callbackProxy);
  if (events.length === 0) return { complete: true, statements: [], problem: null };
  const sent = await alreadySent(deps.sql, events.map((event) => alertEventKey(event.chainId, event.txHash, event.logIndex)));
  const pending = events.filter((event) => !sent.has(alertEventKey(event.chainId, event.txHash, event.logIndex)));
  if (pending.length === 0) return { complete: true, statements: [], problem: null };
  const known = await knownRules(deps.sql, deps.rpc, deps.budget, RESERVE + 1, deps.abi, chain.chainId, chain.executor, pending.map((event) => event.ruleId));
  const chats = await chatsOf(deps.sql, [...known.rules.values()].map((rule) => rule.owner));
  const view = deps.views[chain.chainId];
  if (view === undefined) return { complete: false, statements: [], problem: `no explorer for chain ${chain.chainId}` };
  const statements: Statement[] = [];
  for (const event of pending) {
    const rule = known.rules.get(event.ruleId.toString());
    if (rule === undefined) return { complete: false, statements, problem: null };
    const chatId = chats.get(getAddress(rule.owner));
    if (chatId === undefined) continue;
    if (deps.sends.count >= BOT_LIMITS.MAX_SENDS_PER_RUN || deps.budget.left() <= RESERVE + 2) return { complete: false, statements, problem: null };
    const blockTimestamp = timestamps.get(event.blockNumber) ?? (await deps.rpc.blockTimestamp(chain.chainId, event.blockNumber));
    timestamps.set(event.blockNumber, blockTimestamp);
    deps.budget.take();
    deps.sends.count += 1;
    const result = await deps.telegram.sendMessage(chatId, alertMessage(event, rule, view, deps.registry));
    if (result.kind === "sent") statements.push(sentStatement(event, blockTimestamp, deps.nowMs(), result.messageId));
    else if (result.kind === "failed" && result.status !== null && UNDELIVERABLE.has(result.status)) statements.push(sentStatement(event, blockTimestamp, deps.nowMs(), 0));
    else return { complete: false, statements, problem: `${view.name}: Telegram ${result.kind === "retry_after" ? "asked to wait" : "could not be reached"}; retried next run` };
  }
  return { complete: known.complete, statements, problem: null };
}
