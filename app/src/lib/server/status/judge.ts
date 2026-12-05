import { shownAmount, ETH, LREACT, type AmountToken } from "../../format.ts";
import type { GroqSeen } from "./groqSeen.ts";
import {
  CALLBACKS_AMBER_BELOW, CALLBACKS_RED_BELOW, ENGINE_AMBER_BELOW_WEI, ENGINE_RED_BELOW_WEI, GROQ_REQUESTS_AMBER_BELOW, LAST_RUN_AMBER_AFTER_SECONDS, RPC_STALE_SECONDS,
} from "./thresholds.ts";
import type { Check } from "./types.ts";

export type Read<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: string };

const MS_PER_SECOND = 1_000;

export function ago(seconds: bigint): string {
  if (seconds < 120n) return `${seconds.toString()} s ago`;
  if (seconds < 7_200n) return `${(seconds / 60n).toString()} min ago`;
  if (seconds < 172_800n) return `${(seconds / 3_600n).toString()} h ago`;
  return `${(seconds / 86_400n).toString()} days ago`;
}

function money(wei: bigint, token: AmountToken): { readonly text: string; readonly raw: string } {
  const shown = shownAmount(wei, token);
  return { text: shown.text, raw: `${wei.toString()} wei` };
}

export function rpcCheck(name: string, chainId: number, read: Read<{ readonly number: bigint; readonly timestamp: bigint }>, nowSeconds: bigint): Check {
  const base = { id: `rpc-${chainId}`, title: `${name} RPC` };
  if (!read.ok) return { ...base, level: "red", value: "unreachable", reason: `The public RPC did not answer: ${read.error}`, raw: null };
  const age = nowSeconds - read.value.timestamp;
  const stale = age > RPC_STALE_SECONDS;
  return {
    ...base,
    level: stale ? "amber" : "green",
    value: `block ${read.value.number.toString()}, ${ago(age < 0n ? 0n : age)}`,
    reason: stale ? `The latest block is older than ${RPC_STALE_SECONDS.toString()} s; the RPC may be behind.` : "Answering with a recent block.",
    raw: null,
  };
}

export interface ExecutorRead {
  readonly balance: bigint;
  readonly debt: bigint;
  readonly reserves: bigint;
}

export function executorCheck(name: string, chainId: number, read: Read<ExecutorRead>, measured: { readonly maxCostWei: bigint; readonly n: number } | null): Check {
  const base = { id: `executor-${chainId}`, title: `Executor on ${name}: ETH reserve for callbacks` };
  if (!read.ok) return { ...base, level: "red", value: "not read", reason: `Could not read the executor's balance, prepaid credit or debt: ${read.error}`, raw: null };
  const balance = money(read.value.balance, ETH);
  const prepaid = money(read.value.reserves, ETH);
  const available = read.value.balance + read.value.reserves;
  const value = `${balance.text} balance, ${prepaid.text} prepaid`;
  const raw = `balance ${read.value.balance.toString()} wei; reserves ${read.value.reserves.toString()} wei`;
  if (read.value.debt > 0n) return { ...base, level: "red", value, reason: `The callback proxy records a debt of ${money(read.value.debt, ETH).text}; callbacks stop until it is paid, even if contract balance or prepaid credit is shown.`, raw };
  if (measured === null || measured.maxCostWei === 0n) {
    return { ...base, level: "amber", value, reason: "No measured callback cost on this chain, so callbacks left can't be estimated.", raw };
  }
  const left = available / measured.maxCostWei;
  const level = left < CALLBACKS_RED_BELOW ? "red" : left < CALLBACKS_AMBER_BELOW ? "amber" : "green";
  const cost = money(measured.maxCostWei, ETH).text;
  const why = level === "green" ? "Enough for many callbacks." : `Fewer than ${(level === "red" ? CALLBACKS_RED_BELOW : CALLBACKS_AMBER_BELOW).toString()} callbacks left: top up the executor with ETH.`;
  return { ...base, level, value: `${value}, about ${left.toString()} callbacks at the recorded cost`, reason: `${why} Uses contract balance plus prepaid credit. At the highest measured cost, ${cost} per callback (n=${measured.n}, evidence/callback-cost.json). Future fees can change. No debt.`, raw };
}

export function engineCheck(read: Read<ExecutorRead>): Check {
  const base = { id: "engine", title: "Engine on Reactive Lasna: lREACT balance and system-contract debt" };
  if (!read.ok) return { ...base, level: "red", value: "not read", reason: `Could not read the engine's balance, prepaid credit or debt: ${read.error}`, raw: null };
  const balance = money(read.value.balance, LREACT);
  const prepaid = money(read.value.reserves, LREACT);
  const available = read.value.balance + read.value.reserves;
  const value = `${balance.text} balance, ${prepaid.text} prepaid`;
  if (read.value.debt > 0n) return { ...base, level: "red", value: `${value}, debt ${money(read.value.debt, LREACT).text}`, reason: "Any debt stops every reaction until it is covered.", raw: balance.raw };
  const level = available < ENGINE_RED_BELOW_WEI ? "red" : available < ENGINE_AMBER_BELOW_WEI ? "amber" : "green";
  return { ...base, level, value: `${value}, debt 0`, reason: level === "green" ? "Contract balance and prepaid credit checked, no debt." : "Low combined lREACT balance and prepaid credit. Add fee credit before it runs out.", raw: `balance ${read.value.balance.toString()} wei; reserves ${read.value.reserves.toString()} wei` };
}

export type GroqProbe = { readonly kind: "no_key" } | { readonly kind: "answered"; readonly httpStatus: number; readonly latencyMs: number } | { readonly kind: "failed"; readonly error: string };

export function groqCheck(probe: GroqProbe): Check {
  const base = { id: "groq", title: "Groq (planner model)", raw: null };
  if (probe.kind === "no_key") return { ...base, level: "red", value: "not configured", reason: "GROQ_API_KEY is not set on this server, so /api/plan and /api/break answer PLANNER_NOT_CONFIGURED." };
  if (probe.kind === "failed") return { ...base, level: "red", value: "unreachable", reason: `Groq did not answer: ${probe.error}` };
  if (probe.httpStatus === 200) return { ...base, level: "green", value: `reachable, ${probe.latencyMs} ms`, reason: "The model endpoint answered with this server's key." };
  const level = probe.httpStatus === 429 ? "amber" : "red";
  return { ...base, level, value: `HTTP ${probe.httpStatus}`, reason: probe.httpStatus === 429 ? "Groq is rate-limiting this key right now." : "Groq refused the request; check the key." };
}

export function groqQuotaCheck(seen: GroqSeen | null, breakUsed: number, breakCap: number, nowMs: number): Check {
  const base = { id: "groq-quota", title: "Groq quota, as far as this server knows", raw: null };
  const breakText = `/break today on this server instance: ${breakUsed} of ${breakCap}`;
  if (seen === null) {
    return { ...base, level: "amber", value: `not reported yet; ${breakText}`, reason: "Groq reports remaining quota only on a planning call, and none has run on this server instance since it started." };
  }
  const when = ago(BigInt(Math.max(0, Math.round((nowMs - seen.atMs) / MS_PER_SECOND))));
  if (seen.httpStatus === 429) return { ...base, level: "red", value: `rate-limited ${when}; ${breakText}`, reason: `The last planning call got HTTP 429.${seen.resetRequests === null ? "" : ` Requests reset in ${seen.resetRequests}.`}` };
  const requests = seen.remainingRequests === null ? "requests left not reported" : `${seen.remainingRequests}${seen.limitRequests === null ? "" : ` of ${seen.limitRequests}`} requests left`;
  const tokens = seen.remainingTokens === null ? "" : `, ${seen.remainingTokens}${seen.limitTokens === null ? "" : ` of ${seen.limitTokens}`} tokens left this minute`;
  const low = seen.remainingRequests !== null && seen.remainingRequests < GROQ_REQUESTS_AMBER_BELOW;
  return { ...base, level: low ? "amber" : "green", value: `${requests}${tokens} (at the last planning call, ${when}); ${breakText}`, reason: low ? "Few requests left today." : "Read from Groq's rate-limit headers on the last planning call." };
}

export interface LastRun {
  readonly executedAt: bigint;
  readonly chainName: string;
  readonly ruleId: bigint;
  readonly amountText: string;
  readonly amountRaw: string;
  readonly txHash: string;
}

export type LastRunRead =
  | { readonly kind: "found"; readonly source: "chain" | "evidence"; readonly run: LastRun }
  | { readonly kind: "none"; readonly searched: string; readonly recorded: LastRun }
  | { readonly kind: "limited"; readonly reason: string; readonly recorded: LastRun }
  | { readonly kind: "unread"; readonly error: string; readonly recorded: LastRun }
  | { readonly kind: "failed"; readonly error: string };

function runText(run: LastRun, nowSeconds: bigint): string {
  const age = nowSeconds - run.executedAt;
  return `${ago(age < 0n ? 0n : age)}: rule ${run.ruleId.toString()} on ${run.chainName} sent ${run.amountText}`;
}

function recordedText(run: LastRun, nowSeconds: bigint): string {
  return `the last run on record (evidence/last-run.json) was ${runText(run, nowSeconds)}, tx ${run.txHash}`;
}

export function lastRunCheck(read: LastRunRead, nowSeconds: bigint): Check {
  const base = { id: "last-run", title: "Time since the last executed run" };
  if (read.kind === "failed") return { ...base, level: "red", value: "not searched", reason: `The search is misconfigured: ${read.error}.`, raw: null };
  if (read.kind === "limited") return { ...base, level: "amber", value: "not read just now", reason: `Searching was stopped: ${read.reason}; ${recordedText(read.recorded, nowSeconds)}.`, raw: null };
  if (read.kind === "unread") return { ...base, level: "amber", value: "not read just now", reason: `A public RPC read failed (${read.error}); ${recordedText(read.recorded, nowSeconds)}.`, raw: null };
  if (read.kind === "none") return { ...base, level: "amber", value: "no later run found", reason: `No RuleExecuted followed the engine's recent forwards (${read.searched}); ${recordedText(read.recorded, nowSeconds)}.`, raw: null };
  const old = nowSeconds - read.run.executedAt > LAST_RUN_AMBER_AFTER_SECONDS;
  const where = read.source === "evidence" ? " It is the run recorded in evidence/last-run.json; the engine forwarded nothing since that led to another execution." : "";
  return {
    ...base,
    level: old ? "amber" : "green",
    value: runText(read.run, nowSeconds),
    reason: `${old ? "No rule has executed in the last 24 h; rules run only when triggered." : "A rule executed recently."}${where} Tx ${read.run.txHash}.`,
    raw: read.run.amountRaw,
  };
}

export function previousEngineCheck(deployment: number, read: Read<bigint>): Check {
  const base = { id: `engine-deployment-${deployment}`, title: `Previous deployment ${deployment}: engine on Reactive Lasna (retired)` };
  if (!read.ok) return { ...base, level: "amber", value: "not read", reason: `Could not read the retired engine's balance: ${read.error}. Its rules' evidence stays on /proof.`, raw: null };
  const balance = money(read.value, LREACT);
  return { ...base, level: "green", value: balance.text, reason: "Retired: kept so its recorded runs stay readable. Not used for new rules.", raw: balance.raw };
}

export function notifierCheck(): Check {
  return {
    id: "notifier",
    title: "Telegram notifier",
    level: "amber",
    value: "self-run, not observable here",
    reason: "The notifier runs on the rule owner's own machine with their own bot token. This server never sees it, so it can't say whether it is running or whether a message was delivered.",
    raw: null,
  };
}
