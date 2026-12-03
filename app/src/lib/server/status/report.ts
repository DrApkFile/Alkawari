import type { Address } from "viem";
import { CHAINS, deploymentFor, LASNA_CHAIN_ID } from "../../chains.ts";
import type { GroqSeen } from "./groqSeen.ts";
import { engineCheck, executorCheck, groqCheck, groqQuotaCheck, lastRunCheck, rpcCheck, type GroqProbe, type Read } from "./judge.ts";
import { findLastRun, type ChainIo } from "./lastRun.ts";
import { overallOf, type Check, type StatusReport } from "./types.ts";

export const SYSTEM_CONTRACT: Address = "0x8888888888888888888888888888888888888888";
const MS_PER_SECOND = 1_000;

export interface Measured {
  readonly maxCostWei: bigint;
  readonly n: number;
}

export interface StatusIo extends ChainIo {
  readonly balance: (chainId: number, address: Address) => Promise<bigint>;
  readonly debt: (chainId: number, ledger: Address, address: Address) => Promise<bigint>;
  readonly groq: () => Promise<GroqProbe>;
  readonly groqSeen: () => GroqSeen | null;
  readonly breakUsage: (nowMs: number) => { readonly used: number; readonly cap: number };
  readonly nowMs: () => number;
  readonly measured: (chainId: number) => Measured | null;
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
    const deployment = deploymentFor(chain.chain.id);
    if (deployment === null) return executorCheck(chain.name, chain.chain.id, { ok: false, error: "no executor deployed" }, null);
    const read = await attempt(async () => {
      const [balance, debt] = await Promise.all([io.balance(chain.chain.id, deployment.executor), io.debt(chain.chain.id, deployment.callbackProxy, deployment.executor)]);
      return { balance, debt };
    });
    return executorCheck(chain.name, chain.chain.id, read, io.measured(chain.chain.id));
  }));
}

async function engineChecks(io: StatusIo): Promise<Check> {
  const engine = deploymentFor(Object.values(CHAINS).find((chain) => chain.chain.id !== LASNA_CHAIN_ID)?.chain.id ?? 0)?.engine;
  if (engine === undefined) return engineCheck({ ok: false, error: "no engine deployed" });
  return engineCheck(await attempt(async () => {
    const [balance, debt] = await Promise.all([io.balance(LASNA_CHAIN_ID, engine), io.debt(LASNA_CHAIN_ID, SYSTEM_CONTRACT, engine)]);
    return { balance, debt };
  }));
}

export async function buildReport(io: StatusIo): Promise<StatusReport> {
  const nowMs = io.nowMs();
  const nowSeconds = BigInt(Math.floor(nowMs / MS_PER_SECOND));
  const usage = io.breakUsage(nowMs);
  const [groq, rpcs, executors, engine, lastRun] = await Promise.all([io.groq(), rpcChecks(io, nowSeconds), executorChecks(io), engineChecks(io), findLastRun(io)]);
  const checks = [groqCheck(groq), groqQuotaCheck(io.groqSeen(), usage.used, usage.cap, nowMs), ...rpcs, engine, ...executors, lastRunCheck(lastRun, nowSeconds)];
  return { kind: "status", checkedAt: new Date(nowMs).toISOString(), overall: overallOf(checks), checks };
}
