import { z } from "zod";
import { BLOCK_SECONDS, BOT_LIMITS } from "./limits.ts";
import type { Sql } from "./sql.ts";

const runRow = z.object({ last_run_at_ms: z.number(), last_ok: z.number(), last_problem: z.string().nullable() });
const cursorRow = z.object({ chain_id: z.number(), block: z.number(), latest: z.number(), updated_at: z.number() });
const countRow = z.object({ count: z.number() });

export interface ChainHealth {
  readonly chainId: number;
  readonly cursor: number;
  readonly latestSeen: number;
  readonly lagBlocks: number;
  readonly lagSeconds: number | null;
}

export interface Health {
  readonly kind: "alkawari-hosted-bot-health";
  readonly deployment: number;
  readonly deploymentFound: boolean;
  readonly cronInterval: string;
  readonly lastRunAt: string | null;
  readonly lastRunOk: boolean | null;
  readonly lastProblem: string | null;
  readonly chains: readonly ChainHealth[];
  readonly counts: { readonly linkedWallets: number; readonly sentLast24h: number };
}

const DAY_MS = 24 * 60 * 60 * 1_000;

function secondsOf(chainId: number, blocks: number): number | null {
  const perBlock = BLOCK_SECONDS[chainId];
  return perBlock === undefined ? null : Math.round(blocks * perBlock);
}

export async function readHealth(sql: Sql, deployment: number, deploymentFound: boolean, nowMs: number): Promise<Health> {
  const [runs, cursors, links, sent] = await Promise.all([
    sql.all("SELECT last_run_at_ms, last_ok, last_problem FROM runs WHERE id = 1", []),
    sql.all("SELECT chain_id, block, latest, updated_at FROM cursors ORDER BY chain_id", []),
    sql.all("SELECT COUNT(*) AS count FROM links", []),
    sql.all("SELECT COUNT(*) AS count FROM sent WHERE sent_at_ms >= ? AND message_id > 0", [nowMs - DAY_MS]),
  ]);
  const run = runs[0] === undefined ? null : runRow.parse(runs[0]);
  return {
    kind: "alkawari-hosted-bot-health",
    deployment,
    deploymentFound,
    cronInterval: BOT_LIMITS.CRON_EXPRESSION,
    lastRunAt: run === null ? null : new Date(run.last_run_at_ms).toISOString(),
    lastRunOk: run === null ? null : run.last_ok === 1,
    lastProblem: run?.last_problem ?? null,
    chains: cursors.map((raw) => {
      const row = cursorRow.parse(raw);
      const lagBlocks = Math.max(0, row.latest - row.block);
      return { chainId: row.chain_id, cursor: row.block, latestSeen: row.latest, lagBlocks, lagSeconds: secondsOf(row.chain_id, lagBlocks) };
    }),
    counts: { linkedWallets: countRow.parse(links[0]).count, sentLast24h: countRow.parse(sent[0]).count },
  };
}
