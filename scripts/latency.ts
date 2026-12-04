import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { RefusalReason } from "@alkawari/core";
import { Rpc, type RpcLog } from "./latency/rpc.ts";
import { csvCell, delta, summarise, type Delta } from "./latency/stats.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const LASNA_ID = "5318007";
const RPC_URLS: Readonly<Record<string, string>> = {
  "84532": "https://sepolia.base.org",
  "1301": "https://sepolia.unichain.org",
  [LASNA_ID]: "https://lasna-rpc.rnk.dev/",
};
const CHAIN_NAMES: Readonly<Record<string, string>> = { "84532": "Base Sepolia", "1301": "Unichain Sepolia" };
const PAYMENT = "TOKEN_RECEIVED";
const RUNS = [
  { run: "leash-run-1", step: 1, deployment: 2, kind: PAYMENT, originChain: "84532", originTx: "0x89339aba12a4c53579a7cdc62bba6e0f8c96bd6834c3ccd71a28bf07407b7bb1" },
  { run: "leash-run-1", step: 2, deployment: 2, kind: PAYMENT, originChain: "84532", originTx: "0x30eeb5af01a30156eef90bcd9715d9feb14c372342a8ec7485161fc0af44c80c" },
  { run: "leash-run-1", step: 3, deployment: 2, kind: PAYMENT, originChain: "84532", originTx: "0xf7bb2c2c61fad85e4b37d8ec271b1d99c248ce6ad9d1729e7ccc866f02eb9597" },
  { run: "cross-chain-run-1", step: 1, deployment: 2, kind: PAYMENT, originChain: "84532", originTx: "0x86d50df49ea65a9773094b47cdbad66e4d0209d1a99372785f5fd8852106fb52" },
  { run: "d3-leash-cross-chain", step: 1, deployment: 3, kind: PAYMENT, originChain: "84532", originTx: "0xe2ae97e899d23977490ce1a7daef4480938db883616eca4c925b321755d0ce1e" },
  { run: "d3-leash-cross-chain", step: 2, deployment: 3, kind: PAYMENT, originChain: "84532", originTx: "0xd5d3887de3936d15e0c39216c67f0d0a372eeaa57ccf6f1ea57b598a0bfed3f6" },
  { run: "d3-leash-cross-chain", step: 3, deployment: 3, kind: PAYMENT, originChain: "84532", originTx: "0xf9844ad77153936935dfd5712bb476778aa4d54ba16465d739113e1033bd3426" },
  { run: "d3-nft-watch", step: 1, deployment: 3, kind: "NFT_TRANSFER", originChain: "84532", originTx: "0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622" },
  { run: "d3-approval-watch", step: 1, deployment: 3, kind: "APPROVAL", originChain: "84532", originTx: "0x99046c93795c4181530280c620f1f813192d7ae394a761d277fc7ed7dc2fbc00" },
  { run: "d3-approval-watch", step: 2, deployment: 3, kind: "APPROVAL", originChain: "84532", originTx: "0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b" },
] as const;
type Deployment = (typeof RUNS)[number]["deployment"];
const TOPIC = {
  forwarded: "0x547934ea02b83c141ecac484b779b82875c4ff7c334bbc61ad52c45eb7efb706",
  executed: "0x4e5431166ee8c2fd3fbaaa20a8c8866e79ea9ba54de2cbe80e8c47a9ef5fcc75",
  refused: "0x2a6bc65f2643908e80f228da036f8125a19917ef9b0422925f798d16bbd9354c",
  alert: "0x57be4311f2a282d8b1642a201579c7fde0ce8825924d4ad8743519d4c3a92baf",
  watched: "0x50e83c9e1eb9ae439f2dc5eacb3cfbec51cc24fa8aa9d01e832b03d4e1ad9df6",
} as const;
const SLACK_SECONDS = 5n;
const WINDOW_BLOCKS: Readonly<Record<string, bigint>> = { "84532": 500n, "1301": 100n, [LASNA_ID]: 100n };
const HEADER = [
  "run", "step", "ruleId", "env", "triggerKind", "originChain", "originTx", "originBlock", "originTimestamp", "originTimestampMs",
  "reactiveTx", "reactiveBlock", "reactiveTimestamp", "callbackChain", "callbackTx", "callbackBlock", "callbackTimestamp",
  "callbackTimestampMs", "outcome", "reason", "triggerToReactionMs", "reactionToResultMs", "triggerToResultMs", "seconds", "resolution",
];

const chainEntry = z.object({ engine: z.string(), executor: z.string().nullish(), deployBlock: z.number() }).loose();
const addresses = z.record(z.string(), z.unknown()).parse(JSON.parse(readFileSync(`${ROOT}contracts/addresses.json`, "utf8")));
const current = z.number().parse(addresses["deployment"]);
const retired = z.array(z.record(z.string(), z.unknown())).parse(addresses["retired"]);
const deployed = (chainId: string, deployment: Deployment) => {
  const book = deployment === current ? addresses : retired.find((entry) => entry["deployment"] === deployment);
  if (book === undefined) throw new Error(`deployment ${deployment} is not in contracts/addresses.json`);
  return chainEntry.parse(book[chainId]);
};
const rpcs = new Map(Object.entries(RPC_URLS).map(([id, url]) => [id, new Rpc(url)]));
const rpc = (chainId: string) => {
  const found = rpcs.get(chainId);
  if (found === undefined) throw new Error(`no public RPC for chain ${chainId}`);
  return found;
};
const reasonNames = new Map<number, string>(Object.entries(RefusalReason).map(([name, value]) => [value, name]));
const word = (data: string, index: number) => `0x${data.slice(2 + index * 64, 2 + (index + 1) * 64)}`;

async function windowStart(chainId: string, deployment: Deployment, seconds: bigint): Promise<{ from: bigint; to: bigint }> {
  const chain = rpc(chainId);
  const from = await chain.blockAtOrAfter(seconds - SLACK_SECONDS, BigInt(deployed(chainId, deployment).deployBlock));
  const latest = await chain.latest();
  const to = from + (WINDOW_BLOCKS[chainId] ?? 0n);
  return { from, to: to < latest ? to : latest };
}

async function findReaction(originTx: string, deployment: Deployment, originSeconds: bigint): Promise<{ hash: string; block: bigint; logs: RpcLog[] } | null> {
  const lasna = rpc(LASNA_ID);
  const range = await windowStart(LASNA_ID, deployment, originSeconds);
  const logs = await lasna.logs({ address: deployed(LASNA_ID, deployment).engine, topics: [TOPIC.forwarded], fromBlock: range.from, toBlock: range.to });
  for (const hash of new Set(logs.map((log) => log.transactionHash))) {
    const receipt = await lasna.receipt(hash);
    if (receipt.refTx?.toLowerCase() === originTx.toLowerCase()) {
      return { hash, block: BigInt(receipt.blockNumber), logs: logs.filter((log) => log.transactionHash === hash) };
    }
  }
  return null;
}

async function findResult(chainId: string, deployment: Deployment, ruleTopic: string, triggerKey: string, afterSeconds: bigint): Promise<RpcLog | null> {
  const executor = deployed(chainId, deployment).executor;
  if (executor === null || executor === undefined) throw new Error(`no executor on chain ${chainId}`);
  const range = await windowStart(chainId, deployment, afterSeconds);
  const logs = await rpc(chainId).logs({
    address: executor, topics: [[TOPIC.executed, TOPIC.refused, TOPIC.alert, TOPIC.watched], ruleTopic, triggerKey], fromBlock: range.from, toBlock: range.to,
  });
  if (logs.length > 1) throw new Error(`${logs.length} results for trigger ${triggerKey} on ${chainId}`);
  return logs[0] ?? null;
}

const rows: string[][] = [];
const stages: { readonly [stage in "triggerToReaction" | "reactionToResult" | "triggerToResultSameChain" | "triggerToResultCrossChain"]: Delta[] } = {
  triggerToReaction: [], reactionToResult: [], triggerToResultSameChain: [], triggerToResultCrossChain: [],
};
for (const run of RUNS) {
  const origin = await rpc(run.originChain).receipt(run.originTx);
  const originTime = await rpc(run.originChain).block(BigInt(origin.blockNumber));
  const reaction = await findReaction(run.originTx, run.deployment, originTime.seconds);
  const base = [run.run, run.step, null, "testnet", run.kind, CHAIN_NAMES[run.originChain] ?? run.originChain, run.originTx, originTime.number, originTime.seconds, originTime.ms] as const;
  if (reaction === null) {
    rows.push([...base, ...Array<null>(HEADER.length - base.length).fill(null)].map(csvCell));
    continue;
  }
  const reactionTime = await rpc(LASNA_ID).block(reaction.block);
  stages.triggerToReaction.push(delta(originTime, reactionTime));
  for (const forwarded of reaction.logs) {
    const chainId = BigInt(forwarded.topics[1] ?? "0x0").toString();
    const ruleTopic = forwarded.topics[3] ?? "0x0";
    const result = await findResult(chainId, run.deployment, ruleTopic, word(forwarded.data, 0), reactionTime.seconds);
    const resultTime = result === null ? null : await rpc(chainId).block(BigInt(result.blockNumber));
    const outcome = result === null ? null : result.topics[0] === TOPIC.executed ? "Executed" : result.topics[0] === TOPIC.refused ? "Refused" : result.topics[0] === TOPIC.watched ? "Watched" : "Alert";
    const reason = result !== null && outcome === "Refused" ? (reasonNames.get(Number(BigInt(word(result.data, 0)))) ?? "unknown") : null;
    const toResult = resultTime === null ? null : delta(reactionTime, resultTime);
    const endToEnd = resultTime === null ? null : delta(originTime, resultTime);
    if (toResult !== null) stages.reactionToResult.push(toResult);
    if (endToEnd !== null) stages[chainId === run.originChain ? "triggerToResultSameChain" : "triggerToResultCrossChain"].push(endToEnd);
    rows.push([
      ...base.slice(0, 2), BigInt(ruleTopic).toString(), ...base.slice(3),
      reaction.hash, reaction.block, reactionTime.seconds, CHAIN_NAMES[chainId] ?? chainId, result?.transactionHash ?? null,
      resultTime?.number ?? null, resultTime?.seconds ?? null, resultTime?.ms ?? null, outcome, reason,
      delta(originTime, reactionTime).ms, toResult?.ms ?? null, endToEnd?.ms ?? null,
      endToEnd === null ? null : endToEnd.ms / 1000, endToEnd?.resolution ?? null,
    ].map(csvCell));
  }
}

const summary = Object.fromEntries(Object.entries(stages).filter(([, values]) => values.length > 0).map(([stage, values]) => [stage, summarise(values)]));
writeFileSync(`${ROOT}evidence/loops.csv`, `${[HEADER.join(","), ...rows.map((row) => row.join(","))].join("\n")}\n`);
writeFileSync(`${ROOT}evidence/latency.json`, `${JSON.stringify({
  kind: "latency",
  note: "Generated by scripts/latency.ts from public RPC block timestamps only. Base Sepolia blocks carry timestampMs; Lasna and Unichain Sepolia carry whole seconds, so any stage touching them has 1 s resolution (resolution: s). The Lasna reaction is matched by its receipt's refTx (the origin tx); the result by the executor event's indexed triggerKey.",
  generatedAt: new Date().toISOString(),
  gitCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(),
  rpc: RPC_URLS,
  stages: summary,
}, null, 2)}\n`);
process.stdout.write(`wrote evidence/loops.csv (${rows.length} rows) and evidence/latency.json\n${JSON.stringify(summary, null, 2)}\n`);
