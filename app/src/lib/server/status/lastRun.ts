import { decodeEventLog, isAddressEqual, pad, toEventSelector, toHex, type Hex, type Log } from "viem";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../../abi.ts";
import { chainInfo, currentDeploymentFor, LASNA_CHAIN_ID } from "../../chains.ts";
import { shownAmount } from "../../format.ts";
import { chunksNewestFirst, type LogSource } from "../../status/scan.ts";
import type { AnchorRun, RunAnchor } from "./anchor.ts";
import { BudgetSpent, createBudget, RateLimited, type Budget, type BudgetLimits } from "./budget.ts";
import type { LastRun, LastRunRead } from "./judge.ts";
import { LAST_RUN_MAX_ENGINE_CHUNKS, LAST_RUN_MAX_FORWARDS, LAST_RUN_MAX_WINDOW_CHUNKS, LAST_RUN_SLACK_SECONDS, LAST_RUN_WINDOW_SECONDS } from "./thresholds.ts";

export interface ChainIo {
  readonly source: (chainId: number) => LogSource;
  readonly latest: (chainId: number) => Promise<{ readonly number: bigint; readonly timestamp: bigint }>;
  readonly timeOf: (chainId: number, block: bigint) => Promise<bigint>;
}

interface Point {
  readonly number: bigint;
  readonly timestamp: bigint;
}

interface Forward {
  readonly block: bigint;
  readonly logIndex: number;
  readonly chainId: number;
  readonly executor: Hex;
  readonly ruleId: bigint;
  readonly triggerKey: Hex;
}

const FORWARDED = ENGINE_EVENTS_ABI.filter((item) => item.name === "TriggerForwarded");
const EXECUTED = EXECUTOR_EVENTS_ABI.filter((item) => item.name === "RuleExecuted");

function forwardOf(log: Log): Forward | null {
  if (log.blockNumber === null || log.logIndex === null) return null;
  const decoded = decodeEventLog({ abi: FORWARDED, data: log.data, topics: log.topics, strict: true });
  return { block: log.blockNumber, logIndex: log.logIndex, chainId: Number(decoded.args.chainId), executor: decoded.args.executor, ruleId: decoded.args.ruleId, triggerKey: decoded.args.triggerKey };
}

function runOf(chainId: number, ruleId: bigint, amount: bigint, executedAt: bigint, txHash: string): LastRun {
  const token = TESTNET_REGISTRY.chains.find((chain) => chain.chainId === chainId)?.tokens[0];
  const shown = shownAmount(amount, token === undefined ? null : { symbol: token.symbol, decimals: token.decimals });
  return { executedAt, chainName: chainInfo(chainId)?.name ?? `chain ${chainId.toString()}`, ruleId, amountText: shown.text, amountRaw: shown.raw, txHash };
}

export function recordedRun(anchor: RunAnchor): LastRun {
  const newest = [...anchor.runs].sort((a, b) => (a.timestamp > b.timestamp ? -1 : 1))[0] ?? anchor.runs[0];
  if (newest === undefined) throw new Error("anchor has no runs");
  return runOf(newest.chainId, newest.ruleId, newest.amount, newest.timestamp, newest.tx);
}

function clamp(value: bigint, low: bigint, high: bigint): bigint {
  return value < low ? low : value > high ? high : value;
}

class Search {
  private readonly latestByChain = new Map<number, Promise<Point>>();

  constructor(private readonly io: ChainIo, private readonly budget: Budget, private readonly anchor: RunAnchor) {}

  latest(chainId: number): Promise<Point> {
    const known = this.latestByChain.get(chainId) ?? this.budget.call(() => this.io.latest(chainId));
    this.latestByChain.set(chainId, known);
    return known;
  }

  timeOf(chainId: number, block: bigint): Promise<bigint> {
    return this.budget.call(() => this.io.timeOf(chainId, block));
  }

  async forwards(engine: Hex, fromBlock: bigint): Promise<{ readonly forwards: Forward[]; readonly complete: boolean; readonly searchedFrom: bigint }> {
    const range = chainInfo(LASNA_CHAIN_ID)?.logRange ?? 0n;
    const top = await this.latest(LASNA_CHAIN_ID);
    const chunks = chunksNewestFirst(fromBlock, top.number, range, LAST_RUN_MAX_ENGINE_CHUNKS);
    const query = { address: [engine], topics: [toEventSelector(FORWARDED[0] ?? "")] };
    const found: Forward[] = [];
    for (const chunk of chunks) {
      const logs = await this.budget.call(() => this.io.source(LASNA_CHAIN_ID).getLogs({ ...query, ...chunk }));
      found.push(...logs.map(forwardOf).filter((item): item is Forward => item !== null));
    }
    const sorted = found.sort((a, b) => (a.block === b.block ? b.logIndex - a.logIndex : a.block > b.block ? -1 : 1));
    return { forwards: sorted, complete: chunks.at(-1)?.fromBlock === fromBlock, searchedFrom: chunks.at(-1)?.fromBlock ?? top.number };
  }

  anchored(forward: Forward): AnchorRun | undefined {
    return this.anchor.runs.find((run) => run.chainId === forward.chainId && run.triggerKey.toLowerCase() === forward.triggerKey.toLowerCase());
  }

  async executed(forward: Forward): Promise<LastRun | null> {
    const deployment = currentDeploymentFor(forward.chainId);
    const range = chainInfo(forward.chainId)?.logRange;
    if (deployment === null || range === undefined || !isAddressEqual(deployment.executor, forward.executor)) return null;
    const at = await this.timeOf(LASNA_CHAIN_ID, forward.block);
    const high = await this.latest(forward.chainId);
    const floor = BigInt(deployment.deployBlock);
    const known = this.anchor.runs.find((run) => run.chainId === forward.chainId);
    const low: Point = known === undefined ? { number: floor, timestamp: await this.timeOf(forward.chainId, floor) } : { number: known.block, timestamp: known.timestamp };
    const span = high.number - low.number;
    const seconds = high.timestamp > low.timestamp ? high.timestamp - low.timestamp : 1n;
    const blocksFor = (delta: bigint) => (delta * span) / seconds;
    const guess = clamp(low.number + blocksFor(at - low.timestamp), floor, high.number);
    const centre = clamp(guess + blocksFor(at - (await this.timeOf(forward.chainId, guess))), floor, high.number);
    const from = clamp(centre - blocksFor(LAST_RUN_SLACK_SECONDS), floor, high.number);
    const to = clamp(centre + blocksFor(LAST_RUN_WINDOW_SECONDS), floor, high.number);
    const query = { address: [deployment.executor], topics: [toEventSelector(EXECUTED[0] ?? ""), pad(toHex(forward.ruleId)), forward.triggerKey] };
    for (const chunk of chunksNewestFirst(from, to, range, LAST_RUN_MAX_WINDOW_CHUNKS)) {
      const log = (await this.budget.call(() => this.io.source(forward.chainId).getLogs({ ...query, ...chunk })))[0];
      if (log === undefined || log.blockNumber === null || log.transactionHash === null) continue;
      const decoded = decodeEventLog({ abi: EXECUTED, data: log.data, topics: log.topics, strict: true });
      const executedAt = await this.timeOf(forward.chainId, log.blockNumber);
      return runOf(forward.chainId, forward.ruleId, decoded.args.amount, executedAt, log.transactionHash);
    }
    return null;
  }
}

function errorText(error: unknown): string {
  return error instanceof Error ? error.message.split("\n")[0] ?? "read failed" : "read failed";
}

export async function findLastRun(io: ChainIo, anchor: RunAnchor | null, limits: BudgetLimits): Promise<LastRunRead> {
  const current = TESTNET_REGISTRY.deployments.find((entry) => entry.current);
  const engine = current?.lasnaEngine ?? null;
  if (current === undefined || engine === null) return { kind: "failed", error: "no current deployment with an engine in the registry" };
  if (anchor?.deployment !== current.deployment) return { kind: "failed", error: `evidence/last-run.json is missing or not for deployment ${current.deployment.toString()}` };
  const recorded = recordedRun(anchor);
  const search = new Search(io, createBudget(limits), anchor);
  try {
    const { forwards, complete, searchedFrom } = await search.forwards(engine, anchor.lasna.block);
    const checked = forwards.slice(0, LAST_RUN_MAX_FORWARDS);
    for (const forward of checked) {
      if (search.anchored(forward) !== undefined) return { kind: "found", source: "evidence", run: recorded };
      const found = await search.executed(forward);
      if (found !== null) return { kind: "found", source: "chain", run: found };
    }
    const why = complete ? `the ${checked.length.toString()} newest of ${forwards.length.toString()} forwards since Lasna block ${anchor.lasna.block.toString()} were checked` : `Lasna was searched back to block ${searchedFrom.toString()}, not yet to ${anchor.lasna.block.toString()}`;
    return { kind: "none", searched: why, recorded };
  } catch (error) {
    if (error instanceof RateLimited || error instanceof BudgetSpent) return { kind: "limited", reason: error.message, recorded };
    return { kind: "unread", error: errorText(error), recorded };
  }
}
