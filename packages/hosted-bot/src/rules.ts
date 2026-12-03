import { getAddress, type Address } from "viem";
import { z } from "zod";
import { alertRuleCallData, decodeAlertRule, type AlertRule, type RuleAbi } from "@alkawari/core";
import type { Rpc } from "./rpc.ts";
import type { Budget, Sql, Statement } from "./sql.ts";

const ruleRow = z.object({
  rule_id: z.string(), owner: z.string(), trigger_kind: z.number(), action_token: z.string(), recipient: z.string(), trigger_contract: z.string().nullable(),
});

export interface KnownRules {
  readonly rules: ReadonlyMap<string, AlertRule>;
  readonly complete: boolean;
}

function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(", ");
}

export async function knownRules(sql: Sql, rpc: Rpc, budget: Budget, reserve: number, abi: RuleAbi, chainId: number, executor: Address, ruleIds: readonly bigint[]): Promise<KnownRules> {
  const ids = [...new Set(ruleIds.map((id) => id.toString()))];
  const rules = new Map<string, AlertRule>();
  if (ids.length === 0) return { rules, complete: true };
  const rows = await sql.all(`SELECT rule_id, owner, trigger_kind, action_token, recipient, trigger_contract FROM rule_owners WHERE chain_id = ? AND executor = ? AND rule_id IN (${placeholders(ids.length)})`, [chainId, executor, ...ids]);
  for (const raw of rows) {
    const row = ruleRow.parse(raw);
    rules.set(row.rule_id, { owner: row.owner, triggerKind: row.trigger_kind, actionToken: row.action_token, recipient: row.recipient, triggerContract: row.trigger_contract });
  }
  const inserts: Statement[] = [];
  let complete = true;
  for (const id of ids.filter((candidate) => !rules.has(candidate))) {
    if (budget.left() <= reserve + 1) {
      complete = false;
      break;
    }
    const rule = decodeAlertRule(abi, await rpc.call(chainId, executor, alertRuleCallData(abi, BigInt(id))));
    rules.set(id, rule);
    inserts.push({
      sql: "INSERT OR IGNORE INTO rule_owners (chain_id, executor, rule_id, owner, trigger_kind, action_token, recipient, trigger_contract) VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
      params: [chainId, executor, id, getAddress(rule.owner), rule.triggerKind, rule.actionToken, rule.recipient, rule.triggerContract],
    });
  }
  await sql.batch(inserts);
  return { rules, complete };
}

const linkRow = z.object({ wallet: z.string(), chat_id: z.number() });

export async function chatsOf(sql: Sql, owners: readonly string[]): Promise<ReadonlyMap<string, number>> {
  const unique = [...new Set(owners.map((owner) => getAddress(owner)))];
  const chats = new Map<string, number>();
  if (unique.length === 0) return chats;
  const rows = await sql.all(`SELECT wallet, chat_id FROM links WHERE wallet IN (${placeholders(unique.length)})`, unique);
  for (const raw of rows) {
    const row = linkRow.parse(raw);
    chats.set(getAddress(row.wallet), row.chat_id);
  }
  return chats;
}

const sentRow = z.object({ event_key: z.string() });

export async function alreadySent(sql: Sql, keys: readonly string[]): Promise<ReadonlySet<string>> {
  if (keys.length === 0) return new Set();
  const rows = await sql.all(`SELECT event_key FROM sent WHERE event_key IN (${placeholders(keys.length)})`, keys);
  return new Set(rows.map((raw) => sentRow.parse(raw).event_key));
}
