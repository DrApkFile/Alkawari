import type { Address } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { CHAINS, currentDeploymentFor, LASNA_CHAIN_ID, REACTIVE_SYSTEM_ADDRESS } from "../../chains.ts";
import type { GroqSeen } from "./groqSeen.ts";
import { engineCheck, executorCheck, groqCheck, groqQuotaCheck, lastRunCheck, notifierCheck, previousEngineCheck, rpcCheck, type GroqProbe, type Read } from "./judge.ts";
import { hostedBotCheck, type HostedHealthRead } from "./hostedBot.ts";
import { LAST_RUN_ANCHOR } from "./anchor.ts";
import { findLastRun, type ChainIo } from "./lastRun.ts";
import { LAST_RUN_BACKOFF_MS, LAST_RUN_MAX_REQUESTS } from "./thresholds.ts";
import { overallOf, type Check, type StatusReport } from "./types.ts";

export const SYSTEM_CONTRACT: Address = REACTIVE_SYSTEM_ADDRESS;
const MS_PER_SECOND = 1_000;

export interface Measured {
  readonly maxCostWei: bigint;
  readonly n: number;
}

export interface StatusIo extends ChainIo {
  readonly balance: (chainId: number, address: Address) => Promise<bigint>;
  readonly debt: (chainId: number, ledger: Address, address: Address) => Promise<bigint>;
  readonly reserves: (chainId: number, ledger: Address, address: Address) => Promise<bigint>;
  readonly groq: () => Promise<GroqProbe>;
  readonly groqSeen: () => GroqSeen | null;
  readonly breakUsage: (nowMs: number) => { readonly used: number; readonly cap: number };
  readonly nowMs: () => number;
  readonly measured: (chainId: number) => Measured | null;
  readonly hostedHealth: () => Promise<HostedHealthRead>;
  readonly sleep: (ms: number) => Promise<void>;
}

function message(error: unknown): string {
  return error instanceof Error ? error.message.split("\n")[0] ?? "read failed" : "read failed";
}

async function attempt<T>(read: () => Promise<T>): Promise<Read<T>> {
  try {
    return { ok: true, value: await read() };
  } catch (error) {
    return { ok: false, error: message(error) };
  }
}

async function rpcChecks(io: StatusIo, nowSeconds: bigint): Promise<Check[]> {
  return Promise.all(Object.values(CHAINS).map(async (chain) => rpcCheck(chain.name, chain.chain.id, await attempt(() => io.latest(chain.chain.id)), nowSeconds)));
}

async function executorChecks(io: StatusIo): Promise<Check[]> {
  const actionChains = Object.values(CHAINS).filter((chain) => chain.chain.id !== LASNA_CHAIN_ID);
  return Promise.all(actionChains.map(async (chain) => {
    const deployment = currentDeploymentFor(chain.chain.id);
    if (deployment === null) return executorCheck(chain.name, chain.chain.id, { ok: false, error: "no executor deployed" }, null);
    const read = await attempt(async () => {
      const [balance, debt, reserves] = await Promise.all([io.balance(chain.chain.id, deployment.executor), io.debt(chain.chain.id, deployment.callbackProxy, deployment.executor), io.reserves(chain.chain.id, deployment.callbackProxy, deployment.executor)]);
      return { balance, debt, reserves };
    });
    return executorCheck(chain.name, chain.chain.id, read, io.measured(chain.chain.id));
  }));
}

async function engineChecks(io: StatusIo): Promise<Check> {
  const engine = TESTNET_REGISTRY.deployments.find((entry) => entry.current)?.lasnaEngine ?? null;
  if (engine === null) return engineCheck({ ok: false, error: "no engine deployed" });
  return engineCheck(await attempt(async () => {
    const [balance, debt, reserves] = await Promise.all([io.balance(LASNA_CHAIN_ID, engine), io.debt(LASNA_CHAIN_ID, SYSTEM_CONTRACT, engine), io.reserves(LASNA_CHAIN_ID, SYSTEM_CONTRACT, engine)]);
    return { balance, debt, reserves };
  }));
}

async function previousEngines(io: StatusIo): Promise<Check[]> {
  const previous = TESTNET_REGISTRY.deployments.filter((entry) => !entry.current && entry.chains.length > 0);
  return Promise.all(previous.map(async (entry) => {
    const engine = entry.lasnaEngine;
    const read: Read<bigint> = engine === null ? { ok: false, error: "no engine on record" } : await attempt(() => io.balance(LASNA_CHAIN_ID, engine));
    return previousEngineCheck(entry.deployment, read);
  }));
}

export async function buildReport(io: StatusIo): Promise<StatusReport> {
  const nowMs = io.nowMs();
  const nowSeconds = BigInt(Math.floor(nowMs / MS_PER_SECOND));
  const usage = io.breakUsage(nowMs);
  const [groq, rpcs, executors, engine, lastRun, previous, hosted] = await Promise.all([io.groq(), rpcChecks(io, nowSeconds), executorChecks(io), engineChecks(io), findLastRun(io, LAST_RUN_ANCHOR, { maxRequests: LAST_RUN_MAX_REQUESTS, backoffMs: LAST_RUN_BACKOFF_MS, sleep: io.sleep }), previousEngines(io), io.hostedHealth()]);
  const checks = [groqCheck(groq), groqQuotaCheck(io.groqSeen(), usage.used, usage.cap, nowMs), ...rpcs, engine, ...executors, lastRunCheck(lastRun, nowSeconds), ...previous, notifierCheck(), hostedBotCheck(hosted, nowMs)];
  return { kind: "status", checkedAt: new Date(nowMs).toISOString(), overall: overallOf(checks), checks };
}
