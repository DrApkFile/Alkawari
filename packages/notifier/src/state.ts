import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { z } from "zod";

const uint = z.string().regex(/^\d+$/);

const ruleInfo = z.strictObject({
  owner: z.string(),
  triggerKind: z.number().int(),
  actionToken: z.string(),
  recipient: z.string(),
  triggerContract: z.string().nullable(),
});

const stateSchema = z.strictObject({
  version: z.literal(1),
  deployment: z.number().int(),
  owner: z.string(),
  cursor: z.record(z.string(), uint),
  sent: z.record(z.string(), uint),
  rules: z.record(z.string(), ruleInfo),
});

export type RuleInfo = z.infer<typeof ruleInfo>;
export type NotifierState = z.infer<typeof stateSchema>;

const linkSchema = z.strictObject({ chatId: z.number().int(), owner: z.string(), linkedAt: z.string() });
export type LinkFile = z.infer<typeof linkSchema>;

function writeAtomic(path: string, value: unknown): void {
  mkdirSync(dirname(path), { recursive: true });
  const temp = `${path}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, path);
}

export function emptyState(deployment: number, owner: string): NotifierState {
  return { version: 1, deployment, owner, cursor: {}, sent: {}, rules: {} };
}

export function loadState(path: string, deployment: number, owner: string): NotifierState {
  if (!existsSync(path)) return emptyState(deployment, owner);
  const state = stateSchema.parse(JSON.parse(readFileSync(path, "utf8")));
  if (state.deployment !== deployment || state.owner.toLowerCase() !== owner.toLowerCase()) {
    throw new Error(`the state file ${path} is for deployment ${state.deployment} and ${state.owner}; move it away to start over for this deployment and wallet`);
  }
  return state;
}

export function saveState(path: string, state: NotifierState): void {
  writeAtomic(path, state);
}

export function loadLink(path: string): LinkFile | null {
  if (!existsSync(path)) return null;
  return linkSchema.parse(JSON.parse(readFileSync(path, "utf8")));
}

export function saveLink(path: string, link: LinkFile): void {
  writeAtomic(path, link);
}

export function eventKey(chainId: number, txHash: string, logIndex: number): string {
  return `${chainId}:${txHash.toLowerCase()}:${logIndex}`;
}

export function ruleKey(chainId: number, ruleId: bigint): string {
  return `${chainId}:${ruleId.toString()}`;
}
