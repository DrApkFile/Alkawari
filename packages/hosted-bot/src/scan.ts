import type { DeploymentChain } from "@alkawari/core";
import { RESERVE, scanChunk, type ScanDeps } from "./chunk.ts";
import { BOT_LIMITS, LOG_RANGES } from "./limits.ts";
import { z } from "zod";
import type { Statement } from "./sql.ts";

const cursorRow = z.object({ chain_id: z.number(), block: z.number() });
const LOG_PAIR = 2;

export interface CronReport {
  readonly ok: boolean;
  readonly problems: readonly string[];
  readonly sent: number;
}

function cursorStatement(chainId: number, block: bigint, latest: bigint, nowMs: number): Statement {
  return {
    sql: "INSERT INTO cursors (chain_id, block, latest, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT (chain_id) DO UPDATE SET block = excluded.block, latest = excluded.latest, updated_at = excluded.updated_at",
    params: [chainId, Number(block), Number(latest), nowMs],
  };
}

async function scanChain(deps: ScanDeps, chain: DeploymentChain, stored: bigint | undefined, problems: string[]): Promise<void> {
  const name = deps.views[chain.chainId]?.name ?? `chain ${chain.chainId}`;
  const range = LOG_RANGES[chain.chainId];
  if (range === undefined) {
    problems.push(`${name}: no log range`);
    return;
  }
  const latest = (await deps.rpc.blockNumber(chain.chainId)) - BOT_LIMITS.CONFIRMATIONS;
  if (stored === undefined) {
    await deps.sql.batch([cursorStatement(chain.chainId, latest, latest, deps.nowMs())]);
    return;
  }
  let cursor = stored;
  let pending: Statement[] = [];
  for (let chunk = 0; chunk < BOT_LIMITS.MAX_CHUNKS_PER_CHAIN_PER_RUN && cursor < latest; chunk += 1) {
    if (deps.budget.left() < LOG_PAIR + RESERVE + 1) break;
    const to = cursor + range < latest ? cursor + range : latest;
    const result = await scanChunk(deps, chain, cursor + 1n, to);
    if (result.problem !== null) problems.push(result.problem);
    pending = [...pending, ...result.statements];
    if (!result.complete) break;
    cursor = to;
    if (result.statements.length > 0) {
      await deps.sql.batch([...pending, cursorStatement(chain.chainId, cursor, latest, deps.nowMs())]);
      pending = [];
    }
  }
  await deps.sql.batch([...pending, cursorStatement(chain.chainId, cursor, latest, deps.nowMs())]);
}

function describe(error: unknown): string {
  if (error instanceof Error && error.name === "RpcFailure") return `RpcFailure: ${error.message}`;
  if (error instanceof Error && (error.name === "BudgetExhausted" || error.name === "ZodError")) return error.name;
  return "unexpected error";
}

export async function runCron(deps: ScanDeps, chains: readonly DeploymentChain[]): Promise<CronReport> {
  const problems: string[] = [];
  const rows = await deps.sql.all("SELECT chain_id, block FROM cursors", []);
  const cursors = new Map(rows.map((raw) => cursorRow.parse(raw)).map((row) => [row.chain_id, BigInt(row.block)]));
  for (const chain of chains) {
    try {
      await scanChain(deps, chain, cursors.get(chain.chainId), problems);
    } catch (error) {
      problems.push(`${deps.views[chain.chainId]?.name ?? chain.chainId}: ${describe(error)}; retried next run`);
    }
  }
  return { ok: problems.length === 0, problems, sent: deps.sends.count };
}

export function finishStatements(report: CronReport, nowMs: number): Statement[] {
  const nowSeconds = Math.floor(nowMs / 1_000);
  return [
    {
      sql: "INSERT INTO runs (id, last_run_at_ms, last_ok, last_problem) VALUES (1, ?, ?, ?) ON CONFLICT (id) DO UPDATE SET last_run_at_ms = excluded.last_run_at_ms, last_ok = excluded.last_ok, last_problem = excluded.last_problem",
      params: [nowMs, report.ok ? 1 : 0, report.problems.length === 0 ? null : report.problems.join("; ")],
    },
    { sql: "DELETE FROM sent WHERE sent_at_ms < ?", params: [nowMs - BOT_LIMITS.KEEP_SENT_SECONDS * 1_000] },
    { sql: "DELETE FROM link_codes WHERE expires_at < ?", params: [nowSeconds - BOT_LIMITS.KEEP_CODES_SECONDS] },
    { sql: "DELETE FROM rate_limits WHERE window_start < ?", params: [nowSeconds - BOT_LIMITS.RATE_WINDOW_SECONDS] },
  ];
}
