import { decodeEventLog, isAddressEqual, pad, toEventSelector, toHex, type Hex, type Log } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI } from "../../abi.ts";
import { chainInfo, currentDeploymentFor, LASNA_CHAIN_ID } from "../../chains.ts";
import { shownAmount } from "../../format.ts";
import { blockAtOrBefore, chunksNewestFirst, scanChunks, SCAN_CONCURRENCY, type LogSource } from "../../status/scan.ts";
import { TESTNET_REGISTRY } from "@alkawari/core";
import type { LastRunRead } from "./judge.ts";
import { MAX_BLOCKS_PER_SECOND, LAST_RUN_MAX_ENGINE_CHUNKS, LAST_RUN_MAX_FORWARDS, LAST_RUN_SLACK_SECONDS, LAST_RUN_WINDOW_SECONDS } from "./thresholds.ts";

export interface ChainIo {
  readonly source: (chainId: number) => LogSource;
  readonly latest: (chainId: number) => Promise<{ readonly number: bigint; readonly timestamp: bigint }>;
  readonly timeOf: (chainId: number, block: bigint) => Promise<bigint>;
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

async function recentForwards(io: ChainIo): Promise<{ readonly forwards: Forward[]; readonly searchedFrom: bigint }> {
  const current = TESTNET_REGISTRY.deployments.find((entry) => entry.current);
  const engine = current?.lasnaEngine ?? undefined;
  const lasnaFrom = current?.lasnaDeployBlock ?? null;
  const range = chainInfo(LASNA_CHAIN_ID)?.logRange;
  if (engine === undefined || range === undefined || lasnaFrom === null) throw new Error("no engine deployment");
  const latest = await io.latest(LASNA_CHAIN_ID);
  const chunks = chunksNewestFirst(lasnaFrom, latest.number, range, LAST_RUN_MAX_ENGINE_CHUNKS);
  const query = { address: [engine], topics: [toEventSelector(FORWARDED[0] ?? "")] };
  let searchedFrom = latest.number;
  for (let start = 0; start < chunks.length; start += SCAN_CONCURRENCY) {
    const result = await scanChunks(io.source(LASNA_CHAIN_ID), query, chunks.slice(start, start + SCAN_CONCURRENCY));
    if (!result.ok) throw new Error(`Lasna log read failed at block ${result.failedChunk?.fromBlock.toString() ?? "?"}`);
    searchedFrom = result.scannedFrom ?? searchedFrom;
    const forwards = result.logs.map(forwardOf).filter((item): item is Forward => item !== null);
    if (forwards.length > 0) return { forwards: forwards.sort((a, b) => (a.block === b.block ? b.logIndex - a.logIndex : a.block > b.block ? -1 : 1)), searchedFrom };
  }
  return { forwards: [], searchedFrom };
}

async function executedFor(io: ChainIo, forward: Forward, at: bigint): Promise<LastRunRead | null> {
  const deployment = currentDeploymentFor(forward.chainId);
  const range = chainInfo(forward.chainId)?.logRange;
  if (deployment === null || range === undefined || !isAddressEqual(deployment.executor, forward.executor)) return null;
  const latest = await io.latest(forward.chainId);
  const timeOf = (block: bigint) => io.timeOf(forward.chainId, block);
  const from = await blockAtOrBefore(at - LAST_RUN_SLACK_SECONDS, deployment.deployBlock, latest.number, timeOf);
  const ceiling = from + LAST_RUN_WINDOW_SECONDS * MAX_BLOCKS_PER_SECOND;
  const to = ceiling < latest.number ? ceiling : latest.number;
  const query = { address: [deployment.executor], topics: [toEventSelector(EXECUTED[0] ?? ""), pad(toHex(forward.ruleId)), forward.triggerKey] };
  const result = await scanChunks(io.source(forward.chainId), query, chunksNewestFirst(from, to, range, Number((to - from) / range) + 1));
  const log = result.logs[0];
  if (log === undefined || log.blockNumber === null || log.transactionHash === null) return null;
  const decoded = decodeEventLog({ abi: EXECUTED, data: log.data, topics: log.topics, strict: true });
  const token = TESTNET_REGISTRY.chains.find((chain) => chain.chainId === forward.chainId)?.tokens[0];
  const amount = shownAmount(decoded.args.amount, token === undefined ? null : { symbol: token.symbol, decimals: token.decimals });
  return {
    kind: "found",
    run: { executedAt: await timeOf(log.blockNumber), chainName: chainInfo(forward.chainId)?.name ?? `chain ${forward.chainId}`, ruleId: forward.ruleId, amountText: amount.text, amountRaw: amount.raw, txHash: log.transactionHash },
  };
}

export async function findLastRun(io: ChainIo): Promise<LastRunRead> {
  try {
    const { forwards, searchedFrom } = await recentForwards(io);
    for (const forward of forwards.slice(0, LAST_RUN_MAX_FORWARDS)) {
      const found = await executedFor(io, forward, await io.timeOf(LASNA_CHAIN_ID, forward.block));
      if (found !== null) return found;
    }
    const checked = Math.min(forwards.length, LAST_RUN_MAX_FORWARDS);
    return { kind: "none", searched: `${checked} most recent forwards checked; Lasna searched back to block ${searchedFrom.toString()}` };
  } catch (error) {
    return { kind: "failed", error: error instanceof Error ? error.message.split("\n")[0] ?? "read failed" : "read failed" };
  }
}
