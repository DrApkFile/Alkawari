import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { z } from "zod";
import { PROOF } from "../app/src/lib/proof.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const DIR = "evidence/telegram";
const SCREEN_OFFSET_MINUTES = 60;
const MS_PER_MINUTE = 60_000;

interface Seen {
  readonly file: string;
  readonly text: string;
  readonly shownAt: string | null;
  readonly visibleTx: string | null;
  readonly matchBy: string;
}

const SCREENS: readonly Seen[] = [
  { file: "Screenshot From 2026-12-04 09-58-30.png", text: "rule 1 on Base Sepolia: sent 1 USDC to 0xA1ddEB46…91D4b", shownAt: "06:58", visibleTx: "0xf21145e94bf5be0662b4258f6abcd91ec6f9318338f984b6bf0f8e6215968a8f", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-58-30.png", text: "rule 1 on Unichain Sepolia: sent 1 USDC to 0xA1ddEB46…91D4b", shownAt: "06:58", visibleTx: "0xa6015e89a3756b4cafe401e55dbcbbb59063559319c0b1c09f099c128e10db4a", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-58-05.png", text: "rule 1 on Base Sepolia: sent 1 USDC to 0xA1ddEB46…91D4b", shownAt: "06:59", visibleTx: "0xa4916f6379c5d57f9be18a81433d53ebfdf4e129ead13f89952f02fdad03662c", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-58-05.png", text: "rule 1 on Unichain Sepolia: sent 1 USDC to 0xA1ddEB46…91D4b", shownAt: "06:59", visibleTx: "0x2184c13f54df8aefef604c2b0dcee5354ddeeada7f1534d60c5071a61d29e4d1", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-57-55.png", text: "rule 1 on Base Sepolia: refused a run: DAILY_CAP", shownAt: "07:00", visibleTx: "0x37ed707622ba4319d779152493c6c2c353ee32df750007d040811708f5c9fc11", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-57-55.png", text: "rule 1 on Unichain Sepolia: refused a run: DAILY_CAP", shownAt: "07:00", visibleTx: "0x69dd64edfae69fba677f78644ab029784118c7bf1491009b0a1bc98a869af7f7", matchBy: "tx link" },
  { file: "Screenshot From 2026-12-04 09-57-37.png", text: "rule 3 on Base Sepolia: you approved 0x9cA7A8D9…b487 to spend 5 USDC", shownAt: "07:35", visibleTx: "0x99046c93795c4181530280c620f1f813192d7ae394a761d277fc7ed7dc2fbc00", matchBy: "tx link (the approval itself)" },
  { file: "Screenshot From 2026-12-04 09-57-37.png", text: "rule 2 on Base Sepolia: NFT #1 left your wallet to 0x34B3A8f0…44A8", shownAt: "07:39", visibleTx: "0xcf870830f3f4dead180473d403fe0cbcaef586d565bc6e8f3c4a8ba885389622", matchBy: "tx link (the transfer itself)" },
  { file: "Screenshot From 2026-12-04 09-57-37.png", text: "rule 3 on Base Sepolia: you approved 0x34B3A8f0…44A8 to spend 3 USDC (cut off below this)", shownAt: null, visibleTx: "0xe93b198a0a0dd0697d8f38ee3901b922af6703cee356c3b0cf85395f2a85d86b", matchBy: "text only: spender and amount; its link and time are below the screenshot. The hash is the only 3 USDC approval in the proof" },
];

const sentSchema = z.array(z.object({ results: z.array(z.strictObject({ event_key: z.string(), sent_at_ms: z.number().int(), message_id: z.number().int() })) }).loose()).min(1);

interface Sent {
  readonly atMs: number;
  readonly messageId: number;
}

function hostedSent(): Map<string, Sent> {
  const rows = sentSchema.parse(JSON.parse(readFileSync(`${ROOT}${DIR}/hosted-bot-sent.json`, "utf8")))[0]?.results ?? [];
  return new Map(rows.map((row) => [row.event_key.toLowerCase(), { atMs: row.sent_at_ms, messageId: row.message_id }]));
}

function notifierSent(): Map<string, Sent> {
  const lines = readFileSync(`${ROOT}${DIR}/notifier-deployment-3.log`, "utf8").split("\n");
  const found = lines.map((line) => /^(\S+) sent (\S+) as Telegram message (\d+)$/.exec(line)).filter((match) => match !== null);
  return new Map(found.map((match) => [(match[2] ?? "").toLowerCase(), { atMs: Date.parse(match[1] ?? ""), messageId: Number(match[3]) }]));
}

function callbackFor(tx: string, keys: readonly string[]): string {
  const direct = keys.find((key) => key.split(":")[1] === tx.toLowerCase());
  if (direct !== undefined) return direct;
  const has = (txs: readonly { readonly hash: string }[]) => txs.some((item) => item.hash.toLowerCase() === tx.toLowerCase());
  const run = PROOF.runs.find((candidate) => candidate.lines.some((line) => has(line.txs)));
  const line = run?.lines.find((candidate) => has(candidate.txs));
  const inScope = (txs: readonly { readonly hash: string }[]) => keys.filter((key) => txs.some((item) => item.hash.toLowerCase() === key.split(":")[1]));
  const byLine = inScope(line?.txs ?? []);
  const matches = byLine.length > 0 ? byLine : inScope((run?.lines ?? []).flatMap((candidate) => candidate.txs));
  if (matches.length !== 1) throw new Error(`${tx}: ${matches.length.toString()} sent events in its evidence/proof.json row or run, expected 1`);
  return matches[0] ?? "";
}

function screenTime(ms: number): string {
  return new Date(ms + SCREEN_OFFSET_MINUTES * MS_PER_MINUTE).toISOString().slice(11, 16);
}

function utc(sent: Sent | undefined): string {
  return sent === undefined ? "—" : `${new Date(sent.atMs).toISOString().slice(11, 19)} (#${sent.messageId.toString()})`;
}

function short(hash: string): string {
  return `\`${hash.slice(0, 10)}…${hash.slice(-4)}\``;
}

function main() {
  const hosted = hostedSent();
  const notifier = notifierSent();
  const keys = [...hosted.keys()];
  const used = new Set<string>();
  const rows = SCREENS.map((seen, index) => {
    const key = callbackFor(seen.visibleTx ?? "", keys);
    if (used.has(key)) throw new Error(`${key} matched twice`);
    used.add(key);
    const fromHosted = hosted.get(key);
    const fromNotifier = notifier.get(key);
    const hostedMatch = seen.shownAt === null || fromHosted === undefined ? "not shown" : screenTime(fromHosted.atMs) === seen.shownAt ? "yes" : "no";
    const notifierMatch = seen.shownAt === null || fromNotifier === undefined ? "not shown" : screenTime(fromNotifier.atMs) === seen.shownAt ? "yes" : "no";
    const origin = seen.visibleTx !== null && seen.visibleTx.toLowerCase() !== key.split(":")[1] ? short(seen.visibleTx) : "same";
    return { cells: [String(index + 1), `\`${seen.file.slice(16, 35)}\``, seen.text, seen.shownAt ?? "not visible", short(key.split(":")[1] ?? ""), origin, seen.matchBy, utc(fromHosted), hostedMatch, utc(fromNotifier), notifierMatch], hostedMatch, notifierMatch };
  });
  const unmatched = keys.filter((key) => !used.has(key));
  const hostedYes = rows.filter((row) => row.hostedMatch === "yes").length;
  const notifierNo = rows.filter((row) => row.notifierMatch === "no").length;
  const header = ["#", "Screenshot", "Message (as shown)", "Shown at (UTC+1)", "Event tx (callback)", "Tx linked in the message", "Matched by", "Hosted bot sent, UTC (msg id)", "Hosted time = shown", "Self-run notifier sent, UTC (msg id)", "Notifier time = shown"];
  const table = [header, header.map(() => "---"), ...rows.map((row) => row.cells)].map((cells) => `| ${cells.join(" | ")} |`).join("\n");
  const text = `# Telegram alerts for deployment 3

Generated by \`npx tsx scripts/telegram-evidence.ts\` from the files in this folder and \`evidence/proof.json\`. Do not edit by hand.

## Sources
- The four screenshots: taken by the user on 2026-12-04 and confirmed by them as the alert chat. The screen clock is UTC+1: the chat's "Linked to 0x2B40…" reply shows 4:43 PM, and the hosted bot linked that wallet at 15:43:12 UTC.
- \`hosted-bot-sent.json\`: the hosted bot's \`sent\` table, exported with \`npx wrangler d1 execute alkawari-hosted-bot --remote --json --command "SELECT event_key, sent_at_ms, message_id FROM sent ORDER BY sent_at_ms"\` on 2026-12-04. Event key = chain : callback tx : log index.
- \`notifier-deployment-3.log\`: the self-run notifier's console output for deployment 3, copied unedited (bot @alkawaribot). The \`HTTP request failed\` lines are passes it retried.

## Which bot the screenshots show
The hosted bot (@alkawarialertsbot), not the self-run notifier (@alkawaribot). Both sent all ${keys.length.toString()} events, with the same text, seconds apart, to two different chats. The shown minute equals the hosted bot's send minute for ${hostedYes.toString()} of ${rows.filter((row) => row.hostedMatch !== "not shown").length.toString()} messages with a visible time; the self-run notifier's differs for ${notifierNo.toString()} of them. The "Linked to 0x2B40…" reply above the alerts is the hosted bot's wording; the notifier's link message reads "Linked. Alkawari alerts for …".

## Matching
${table}

Events in the hosted bot's log not matched to a screenshot: ${unmatched.length === 0 ? "none" : unmatched.join(", ")}.
`;
  writeFileSync(`${ROOT}${DIR}/README.md`, text);
  process.stdout.write(`wrote ${DIR}/README.md: ${rows.length.toString()} messages, hosted time matches ${hostedYes.toString()}, notifier time differs ${notifierNo.toString()}, unmatched ${unmatched.length.toString()}\n`);
}

main();
