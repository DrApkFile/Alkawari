import { randomInt } from "node:crypto";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { TESTNET_REGISTRY } from "./coreParts.ts";
import { readConfig, redact } from "./config.ts";
import { linkedText, waitForCode } from "./link.ts";
import { BASE_SEPOLIA_ID, chainViews, liveClients, liveReader, liveSource, UNICHAIN_SEPOLIA_ID } from "./live.ts";
import { runPass } from "./pass.ts";
import { loadLink, loadState, saveLink, saveState } from "./state.ts";
import { telegramApi } from "./telegram.ts";

const ENV_FILE = new URL("../.env", import.meta.url);
const POLL_MS = 8_000;
const CODE_DIGITS = 6;
const FROM_BLOCK = /^--from-block=(\d+):(\d+)$/;

function out(line: string): void {
  process.stdout.write(`${new Date().toISOString()} ${line}\n`);
}

function startBlocks(args: readonly string[]): Record<number, bigint> {
  const blocks: Record<number, bigint> = {};
  for (const arg of args) {
    const match = FROM_BLOCK.exec(arg);
    if (match?.[1] !== undefined && match[2] !== undefined) blocks[Number(match[1])] = BigInt(match[2]);
  }
  return blocks;
}

async function main(): Promise<void> {
  if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);
  const [command, ...rest] = process.argv.slice(2);
  const read = readConfig(process.env, BASE_SEPOLIA_ID, UNICHAIN_SEPOLIA_ID);
  if (!read.ok) throw new Error(`notifier configuration: ${read.problems.join("; ")}`);
  const { config } = read;
  const token = config.botToken;
  const api = telegramApi(token, (url, init) => fetch(url, init));
  const deployment = TESTNET_REGISTRY.deployments.find((entry) => entry.current);
  if (deployment === undefined) throw new Error("addresses.json names no current deployment");
  const linkPath = join(config.stateDir, "link.json");
  const statePath = join(config.stateDir, `state-deployment-${deployment.deployment}.json`);
  try {
    if (command === "link") {
      const code = randomInt(10 ** (CODE_DIGITS - 1), 10 ** CODE_DIGITS).toString();
      out(`Send this code to your bot within 5 minutes: ${code}`);
      const linked = await waitForCode({ api, nowMs: Date.now, code });
      if (!linked.ok) throw new Error(linked.reason);
      saveLink(linkPath, { chatId: linked.chatId, owner: config.owner, linkedAt: new Date().toISOString() });
      await api.sendMessage(linked.chatId, linkedText(config.owner, deployment.deployment));
      out(`Linked. The chat ID is saved in ${linkPath}.`);
      return;
    }
    if (command !== "run") throw new Error("usage: npm run link -w @alkawari/notifier | npm start -w @alkawari/notifier [-- --from-block=<chainId>:<block>]");
    const link = loadLink(linkPath);
    if (link === null) throw new Error("no linked chat: run the link command first");
    const clients = liveClients(config.rpcUrls);
    const state = loadState(statePath, deployment.deployment, config.owner);
    const deps = {
      source: liveSource(clients), reader: liveReader(clients), api, chatId: link.chatId, owner: config.owner, deployment, registry: TESTNET_REGISTRY,
      chains: chainViews(), save: (next: typeof state) => { saveState(statePath, next); }, sleep: (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)), log: out,
    };
    out(`Watching deployment ${deployment.deployment} for rules owned by ${config.owner}. Ctrl-C stops it; the state file keeps the cursor.`);
    const starts = startBlocks(rest);
    for (;;) {
      const result = await runPass(deps, state, starts);
      for (const error of result.errors) out(`not done this pass: ${redact(error, token)}`);
      await deps.sleep(POLL_MS);
    }
  } catch (error) {
    process.stderr.write(`notifier stopped: ${redact(error instanceof Error ? error.message : String(error), token)}\n`);
    process.exitCode = 1;
  }
}

await main();
