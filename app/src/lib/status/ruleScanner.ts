import { pad, toEventSelector, toHex, type Hex } from "viem";
import { ENGINE_EVENTS_ABI, EXECUTOR_EVENTS_ABI, PROXY_EVENTS_ABI } from "../abi.ts";
import { chainInfo, deploymentFor, LASNA_CHAIN_ID, type Deployment } from "../chains.ts";
import { decodeRuleLogs, type RuleEvent, type RuleRef } from "./events.ts";
import { blockNear, chunksNewestFirst, chunksOldestFirst, scanChunks, type LogQuery, type LogSource } from "./scan.ts";

export const MAX_CHUNKS_PER_PASS = 40;
export const ENGINE_FLOOR_MARGIN_SECONDS = 600n;
export const CREATION_FLOOR_MARGIN_SECONDS = 60n;

export interface ChainCursor {
  readonly floor: bigint;
  readonly scannedFrom: bigint | null;
  readonly scannedTo: bigint | null;
  readonly ok: boolean;
}

export interface ScannerState {
  readonly ref: RuleRef;
  readonly executor: ChainCursor;
  readonly engine: ChainCursor | null;
  readonly events: readonly RuleEvent[];
  readonly latestTimestamp: bigint | null;
  readonly headBlock: bigint | null;
  readonly located: boolean;
}

export interface ScannerIo {
  readonly source: (chainId: number) => LogSource;
  readonly latest: (chainId: number) => Promise<{ readonly number: bigint; readonly timestamp: bigint }>;
  readonly timeOf: (chainId: number, block: bigint) => Promise<bigint>;
  readonly createdAt: (ref: RuleRef) => Promise<bigint | null>;
}

function topic(value: bigint | Hex): Hex {
  return typeof value === "bigint" ? pad(toHex(value)) : pad(value);
}

function executorQuery(ref: RuleRef, proxy: Hex): LogQuery {
  const selectors = [...EXECUTOR_EVENTS_ABI, ...PROXY_EVENTS_ABI].map((item) => toEventSelector(item));
  return { address: [ref.executor, proxy], topics: [selectors, [topic(ref.ruleId), topic(ref.executor)]] };
}

function engineQuery(ref: RuleRef, engine: Hex): LogQuery {
  const selectors = ENGINE_EVENTS_ABI.map((item) => toEventSelector(item));
  return { address: [engine], topics: [selectors, topic(BigInt(ref.chainId)), topic(ref.executor), topic(ref.ruleId)] };
}

function merge(old: readonly RuleEvent[], fresh: readonly RuleEvent[]): RuleEvent[] {
  const seen = new Set(old.map((event) => `${event.chainId}:${event.txHash}:${event.logIndex}`));
  return [...old, ...fresh.filter((event) => !seen.has(`${event.chainId}:${event.txHash}:${event.logIndex}`))];
}

async function scanWindow(io: ScannerIo, chainId: number, query: LogQuery, ref: RuleRef, span: { readonly from: bigint; readonly to: bigint; readonly direction: "up" | "down" }, source: "executor" | "engine") {
  const range = chainInfo(chainId)?.logRange;
  if (range === undefined) throw new Error(`no log range for chain ${chainId}`);
  const chunks = span.direction === "up" ? chunksOldestFirst(span.from, span.to, range, MAX_CHUNKS_PER_PASS) : chunksNewestFirst(span.from, span.to, range, MAX_CHUNKS_PER_PASS);
  const result = await scanChunks(io.source(chainId), query, chunks);
  return { ...result, events: decodeRuleLogs(result.logs, chainId, ref, source) };
}

function extend(cursor: ChainCursor, result: { readonly ok: boolean; readonly scannedFrom: bigint | null; readonly scannedTo: bigint | null }, direction: "up" | "down"): ChainCursor {
  if (direction === "up") return { ...cursor, scannedTo: result.scannedTo ?? cursor.scannedTo, scannedFrom: cursor.scannedFrom ?? result.scannedFrom, ok: result.ok };
  return { ...cursor, scannedFrom: result.scannedFrom ?? cursor.scannedFrom, scannedTo: cursor.scannedTo ?? result.scannedTo, ok: result.ok };
}

async function startEngine(io: ScannerIo, events: readonly RuleEvent[], ref: RuleRef): Promise<ChainCursor | null> {
  const created = events.find((event) => event.name === "RuleCreated");
  if (created === undefined) return null;
  const createdAt = await io.timeOf(ref.chainId, created.blockNumber);
  const latest = await io.latest(LASNA_CHAIN_ID);
  const lasnaFrom = deploymentOf(ref).lasnaDeployBlock;
  if (lasnaFrom === null) throw new Error(`deployment ${ref.deployment} has no Lasna deploy block on record`);
  const low = { number: lasnaFrom, timestamp: await io.timeOf(LASNA_CHAIN_ID, lasnaFrom) };
  const floor = await blockNear(createdAt, low, latest, ENGINE_FLOOR_MARGIN_SECONDS, (block) => io.timeOf(LASNA_CHAIN_ID, block));
  return { floor, scannedFrom: null, scannedTo: null, ok: true };
}

function windowOf(cursor: ChainCursor, latest: bigint, direction: "up" | "down"): { readonly from: bigint; readonly to: bigint; readonly direction: "up" | "down" } {
  if (direction === "up" || cursor.scannedTo === null) return { from: cursor.scannedTo === null ? cursor.floor : cursor.scannedTo + 1n, to: latest, direction: "up" };
  return { from: cursor.floor, to: (cursor.scannedFrom ?? latest + 1n) - 1n, direction: "down" };
}

async function advance(io: ScannerIo, cursor: ChainCursor, chainId: number, query: LogQuery, ref: RuleRef, source: "executor" | "engine", direction: "up" | "down") {
  const latest = await io.latest(chainId);
  const span = windowOf(cursor, latest.number, direction);
  if (span.from > span.to) return { cursor, events: [], latestTimestamp: latest.timestamp, headBlock: latest.number };
  const result = await scanWindow(io, chainId, query, ref, span, source);
  return { cursor: extend(cursor, result, span.direction), events: result.events, latestTimestamp: latest.timestamp, headBlock: latest.number };
}

function deploymentOf(ref: RuleRef): Deployment {
  const deployment = deploymentFor(ref.deployment, ref.chainId);
  if (deployment === null) throw new Error(`deployment ${ref.deployment} has no Alkawari executor on chain ${ref.chainId}`);
  return deployment;
}

async function located(io: ScannerIo, state: ScannerState): Promise<ScannerState> {
  if (state.located) return state;
  const createdAt = await io.createdAt(state.ref);
  if (createdAt === null) return { ...state, located: true };
  const deployment = deploymentOf(state.ref);
  const low = { number: deployment.deployBlock, timestamp: await io.timeOf(state.ref.chainId, deployment.deployBlock) };
  const high = await io.latest(state.ref.chainId);
  const floor = await blockNear(createdAt, low, high, CREATION_FLOOR_MARGIN_SECONDS, (block) => io.timeOf(state.ref.chainId, block));
  return { ...state, located: true, executor: { ...state.executor, floor } };
}

async function pass(io: ScannerIo, start: ScannerState, direction: "up" | "down"): Promise<ScannerState> {
  const state = await located(io, start);
  const deployment = deploymentOf(state.ref);
  const exec = await advance(io, state.executor, state.ref.chainId, executorQuery(state.ref, deployment.callbackProxy), state.ref, "executor", direction);
  const events = merge(state.events, exec.events);
  const engineCursor = state.engine ?? (await startEngine(io, events, state.ref));
  if (engineCursor === null) return { ...state, executor: exec.cursor, events, engine: null, latestTimestamp: exec.latestTimestamp, headBlock: exec.headBlock };
  const engine = await advance(io, engineCursor, LASNA_CHAIN_ID, engineQuery(state.ref, deployment.engine), state.ref, "engine", direction);
  return { ...state, executor: exec.cursor, engine: engine.cursor, events: merge(events, engine.events), latestTimestamp: exec.latestTimestamp, headBlock: exec.headBlock };
}

export function initialState(ref: RuleRef, fromHint: bigint | null): ScannerState {
  const deployment = deploymentOf(ref);
  const hinted = fromHint !== null && fromHint >= deployment.deployBlock;
  const floor = hinted ? fromHint : deployment.deployBlock;
  return { ref, executor: { floor, scannedFrom: null, scannedTo: null, ok: true }, engine: null, events: [], latestTimestamp: null, headBlock: null, located: hinted };
}

export function refresh(io: ScannerIo, state: ScannerState): Promise<ScannerState> {
  return pass(io, state, "up");
}

export function scanOlder(io: ScannerIo, state: ScannerState): Promise<ScannerState> {
  return pass(io, state, "down");
}

export function executorComplete(state: ScannerState): boolean {
  return state.executor.scannedFrom !== null && state.executor.scannedFrom <= state.executor.floor;
}

export function engineComplete(state: ScannerState): boolean {
  return state.engine !== null && state.engine.scannedFrom !== null && state.engine.scannedFrom <= state.engine.floor;
}

export function caughtUp(state: ScannerState): boolean {
  const engineDone = state.engine === null || (state.engine.scannedTo !== null && state.engine.ok);
  return state.executor.ok && state.executor.scannedTo !== null && state.headBlock !== null && state.executor.scannedTo >= state.headBlock && engineDone;
}
