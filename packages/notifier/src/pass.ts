import { pad, toEventSelector, type Address, type Hex, type Log } from "viem";
import type { DeploymentChain, DeploymentEntry, Registry } from "./coreParts.ts";
import { CALLBACK_FAILURE_ABI, decodeLogs, type NotifierEvent } from "./events.ts";
import { messageFor, type ChainView } from "./messages.ts";
import { readRuleInfo, type ContractReader } from "./rules.ts";
import { eventKey, ruleKey, type NotifierState, type RuleInfo } from "./state.ts";
import type { TelegramApi } from "./telegram.ts";

export const CONFIRMATIONS = 2n;
export const MAX_BLOCKS_PER_PASS = 20_000n;
export const KEEP_SENT_BLOCKS = 2_000n;
export const MAX_SEND_ATTEMPTS = 3;
const MS_PER_SECOND = 1_000;

export interface LogQuery {
  readonly address: Address;
  readonly topics: readonly (Hex | null)[];
}

export interface ChainSource {
  readonly latest: (chainId: number) => Promise<bigint>;
  readonly logs: (chainId: number, query: LogQuery, fromBlock: bigint, toBlock: bigint) => Promise<readonly Log[]>;
}

export interface PassDeps {
  readonly source: ChainSource;
  readonly reader: ContractReader;
  readonly api: TelegramApi;
  readonly chatId: number;
  readonly owner: Address;
  readonly deployment: DeploymentEntry;
  readonly registry: Registry;
  readonly chains: Readonly<Record<number, ChainView & { readonly logRange: bigint }>>;
  readonly save: (state: NotifierState) => void;
  readonly sleep: (ms: number) => Promise<void>;
  readonly log: (line: string) => void;
}

export interface SentRecord {
  readonly key: string;
  readonly messageId: number;
}

export interface PassResult {
  readonly state: NotifierState;
  readonly sent: readonly SentRecord[];
  readonly errors: readonly string[];
}

async function readLogs(deps: PassDeps, chain: DeploymentChain, from: bigint, to: bigint): Promise<NotifierEvent[]> {
  const range = deps.chains[chain.chainId]?.logRange;
  if (range === undefined) throw new Error(`no log range for chain ${chain.chainId}`);
  const failure = toEventSelector(CALLBACK_FAILURE_ABI[0]);
  const logs: Log[] = [];
  for (let start = from; start <= to; start += range) {
    const end = start + range - 1n < to ? start + range - 1n : to;
    logs.push(...(await deps.source.logs(chain.chainId, { address: chain.executor, topics: [] }, start, end)));
    logs.push(...(await deps.source.logs(chain.chainId, { address: chain.callbackProxy, topics: [failure, pad(chain.executor)] }, start, end)));
  }
  return decodeLogs(logs, chain.chainId, chain.executor, chain.callbackProxy);
}

async function ruleOf(deps: PassDeps, state: NotifierState, chain: DeploymentChain, ruleId: bigint): Promise<RuleInfo> {
  const key = ruleKey(chain.chainId, ruleId);
  const known = state.rules[key];
  if (known !== undefined) return known;
  const info = await readRuleInfo(deps.reader, deps.deployment.abi, chain.chainId, chain.executor, ruleId);
  state.rules[key] = info;
  deps.save(state);
  return info;
}

async function send(deps: PassDeps, text: string): Promise<{ readonly ok: true; readonly messageId: number } | { readonly ok: false; readonly error: string }> {
  for (let attempt = 1; attempt <= MAX_SEND_ATTEMPTS; attempt += 1) {
    const result = await deps.api.sendMessage(deps.chatId, text);
    if (result.kind === "sent") return { ok: true, messageId: result.messageId };
    if (result.kind === "failed") return { ok: false, error: result.error };
    await deps.sleep(result.seconds * MS_PER_SECOND);
  }
  return { ok: false, error: `Telegram kept asking to wait after ${MAX_SEND_ATTEMPTS} attempts` };
}

function prune(state: NotifierState, chainId: number, cursor: bigint): void {
  for (const [key, block] of Object.entries(state.sent)) {
    if (key.startsWith(`${chainId}:`) && BigInt(block) + KEEP_SENT_BLOCKS < cursor) Reflect.deleteProperty(state.sent, key);
  }
}

async function chainPass(deps: PassDeps, state: NotifierState, chain: DeploymentChain, startAt: bigint | null, sent: SentRecord[]): Promise<void> {
  const view = deps.chains[chain.chainId];
  if (view === undefined) throw new Error(`no explorer for chain ${chain.chainId}`);
  const latest = (await deps.source.latest(chain.chainId)) - CONFIRMATIONS;
  const stored = state.cursor[String(chain.chainId)];
  if (stored === undefined) {
    state.cursor[String(chain.chainId)] = (startAt === null ? latest : startAt - 1n).toString();
    deps.save(state);
    if (startAt === null) return;
  }
  const cursor = BigInt(state.cursor[String(chain.chainId)] ?? latest.toString());
  const from = cursor + 1n;
  const to = latest < cursor + MAX_BLOCKS_PER_PASS ? latest : cursor + MAX_BLOCKS_PER_PASS;
  if (from > to) return;
  for (const event of await readLogs(deps, chain, from, to)) {
    const key = eventKey(event.chainId, event.txHash, event.logIndex);
    if (state.sent[key] !== undefined) continue;
    const rule = await ruleOf(deps, state, chain, event.ruleId);
    if (rule.owner.toLowerCase() !== deps.owner.toLowerCase()) continue;
    const result = await send(deps, messageFor(event, rule, view, deps.registry));
    if (!result.ok) throw new Error(`stopped at ${key}: ${result.error}; the cursor stays before it, so it is retried next pass`);
    state.sent[key] = event.blockNumber.toString();
    deps.save(state);
    sent.push({ key, messageId: result.messageId });
    deps.log(`sent ${key} as Telegram message ${result.messageId}`);
  }
  state.cursor[String(chain.chainId)] = to.toString();
  prune(state, chain.chainId, to);
  deps.save(state);
}

export async function runPass(deps: PassDeps, state: NotifierState, startAt: Readonly<Record<number, bigint>>): Promise<PassResult> {
  const sent: SentRecord[] = [];
  const errors: string[] = [];
  for (const chain of deps.deployment.chains) {
    try {
      await chainPass(deps, state, chain, startAt[chain.chainId] ?? null, sent);
    } catch (error) {
      errors.push(`${deps.chains[chain.chainId]?.name ?? chain.chainId}: ${error instanceof Error ? error.message.split("\n")[0] : String(error)}`);
    }
  }
  return { state, sent, errors };
}
