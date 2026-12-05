import { hostedBotUrl } from "../hostedBotUrl.ts";
import type { HostedHealthRead } from "./hostedBot.ts";
import callbackCost from "../../../../../evidence/callback-cost.json" with { type: "json" };
import { parseAbi } from "viem";
import { z } from "zod";
import { PLANNER_MODEL, readPlannerConfig } from "@alkawari/planner";
import { isAddress, isAddressEqual } from "viem";
import { currentDeploymentFor } from "../../chains.ts";
import { logSource, publicClient } from "../../clients.ts";
import { breakUsage } from "../breakDeps.ts";
import { lastGroqSeen } from "./groqSeen.ts";
import type { GroqProbe } from "./judge.ts";
import { buildReport, type Measured, type StatusIo } from "./report.ts";
import { GROQ_TIMEOUT_MS, STATUS_CACHE_MS } from "./thresholds.ts";
import type { StatusReport } from "./types.ts";

const DEBT_ABI = parseAbi(["function debt(address) view returns (uint256)", "function reserves(address) view returns (uint256)"]);
const GROQ_MODEL_URL = `https://api.groq.com/openai/v1/models/${PLANNER_MODEL}`;

const costSchema = z.object({ chains: z.record(z.string(), z.object({ executor: z.string(), n: z.number().int(), maxCostWei: z.string().regex(/^\d+$/) }).loose()) }).loose();
const COSTS = costSchema.parse(callbackCost).chains;

function measured(chainId: number): Measured | null {
  const entry = COSTS[String(chainId)];
  const executor = currentDeploymentFor(chainId)?.executor;
  if (entry === undefined || executor === undefined || !isAddress(entry.executor) || !isAddressEqual(entry.executor, executor)) return null;
  return { maxCostWei: BigInt(entry.maxCostWei), n: entry.n };
}

async function probeGroq(): Promise<GroqProbe> {
  const config = readPlannerConfig(process.env);
  if (!config.ok) return { kind: "no_key" };
  const started = performance.now();
  try {
    const response = await fetch(GROQ_MODEL_URL, { headers: { authorization: `Bearer ${config.config.apiKey}` }, signal: AbortSignal.timeout(GROQ_TIMEOUT_MS) });
    return { kind: "answered", httpStatus: response.status, latencyMs: Math.round(performance.now() - started) };
  } catch (error) {
    return { kind: "failed", error: error instanceof Error ? error.name : "network error" };
  }
}

const HOSTED_HEALTH_TIMEOUT_MS = 5_000;

async function readHostedHealth(): Promise<HostedHealthRead> {
  const base = hostedBotUrl();
  if (base === null) return { kind: "not_configured" };
  try {
    const response = await fetch(`${base}/health`, { signal: AbortSignal.timeout(HOSTED_HEALTH_TIMEOUT_MS), cache: "no-store" });
    return { kind: "read", body: await response.json() };
  } catch (error) {
    return { kind: "unreachable", error: error instanceof Error ? error.name : "read failed" };
  }
}

function liveIo(): StatusIo {
  const times = new Map<string, Promise<bigint>>();
  return {
    source: logSource,
    latest: async (chainId) => {
      const block = await publicClient(chainId).getBlock({ blockTag: "latest" });
      return { number: block.number, timestamp: block.timestamp };
    },
    timeOf: (chainId, block) => {
      const key = `${chainId}:${block.toString()}`;
      const known = times.get(key) ?? publicClient(chainId).getBlock({ blockNumber: block }).then((found) => found.timestamp);
      times.set(key, known);
      return known;
    },
    balance: (chainId, address) => publicClient(chainId).getBalance({ address }),
    debt: (chainId, ledger, address) => publicClient(chainId).readContract({ address: ledger, abi: DEBT_ABI, functionName: "debt", args: [address] }),
    reserves: (chainId, ledger, address) => publicClient(chainId).readContract({ address: ledger, abi: DEBT_ABI, functionName: "reserves", args: [address] }),
    groq: probeGroq,
    groqSeen: lastGroqSeen,
    breakUsage,
    nowMs: () => Date.now(),
    measured,
    hostedHealth: readHostedHealth,
    sleep: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
  };
}

let cached: { readonly atMs: number; readonly report: Promise<StatusReport> } | null = null;

export function statusReport(): Promise<StatusReport> {
  const nowMs = Date.now();
  if (cached !== null && nowMs - cached.atMs < STATUS_CACHE_MS) return cached.report;
  const report = buildReport(liveIo());
  cached = { atMs: nowMs, report };
  return report;
}

export function reportJson(report: StatusReport): string {
  return JSON.stringify(report, (_key, value: unknown) => (typeof value === "bigint" ? value.toString() : value));
}
