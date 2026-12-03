import { baseSepolia, unichainSepolia } from "viem/chains";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { telegramApi } from "@alkawari/notifier/telegram";
import { readBotConfig, type BotConfig, type Env } from "./config.ts";
import { handleRequest } from "./http.ts";
import { BOT_LIMITS } from "./limits.ts";
import { jsonRpc } from "./rpc.ts";
import { finishStatements, runCron } from "./scan.ts";
import { Budget, countedSql, d1Sql } from "./sql.ts";

const VIEWS = Object.fromEntries([baseSepolia, unichainSepolia].map((chain) => [chain.id, { name: chain.name, explorer: chain.blockExplorers.default.url }]));

const notConfigured = () => new Response(JSON.stringify({ ok: false, code: "NOT_CONFIGURED", message: "The bot service is missing its settings." }), { status: 503, headers: { "content-type": "application/json" } });

export async function cronOnce(env: Env, config: BotConfig, nowMs: () => number): Promise<void> {
  const budget = new Budget(BOT_LIMITS.CRON_SUBREQUEST_BUDGET);
  const sql = countedSql(d1Sql(env.DB), budget);
  const deployment = config.deployment;
  if (deployment === null) {
    await sql.batch(finishStatements({ ok: false, problems: [`deployment ${config.deploymentId} is not in addresses.json`], sent: 0 }, nowMs()));
    return;
  }
  const deps = {
    sql, budget, nowMs, abi: deployment.abi, registry: TESTNET_REGISTRY, views: VIEWS, sends: { count: 0 },
    rpc: jsonRpc(config.rpcUrls, (url, init) => fetch(url, init), budget),
    telegram: telegramApi(config.botToken, (url, init) => fetch(url, init)),
  };
  const report = await runCron(deps, deployment.chains);
  await d1Sql(env.DB).batch(finishStatements(report, nowMs()));
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const config = readBotConfig(env);
    if (config === null) return notConfigured();
    const budget = new Budget(BOT_LIMITS.HTTP_SUBREQUEST_BUDGET);
    return handleRequest(request, { sql: countedSql(d1Sql(env.DB), budget), config, nowMs: () => Date.now(), random: (bytes) => { crypto.getRandomValues(bytes); } });
  },
  async scheduled(_controller: unknown, env: Env): Promise<void> {
    const config = readBotConfig(env);
    if (config === null) return;
    await cronOnce(env, config, () => Date.now());
  },
};
