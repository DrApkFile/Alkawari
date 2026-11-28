import { z } from "zod";
import raw from "../../../evidence/proof.json" with { type: "json" };

const txSchema = z.strictObject({
  hash: z.string().regex(/^0x[0-9a-fA-F]{64}$/),
  chainId: z.number().int().nullable(),
  chainName: z.string().nullable(),
  blockNumber: z.string().nullable(),
  status: z.enum(["success", "reverted"]).nullable(),
});

const lineSchema = z.strictObject({ kind: z.enum(["table", "list"]), cells: z.array(z.string()), txs: z.array(txSchema) });

const runSchema = z.strictObject({
  anchor: z.string(),
  title: z.string(),
  claims: z.array(z.strictObject({ id: z.string(), claim: z.string() })),
  header: z.array(z.string()).nullable(),
  lines: z.array(lineSchema),
});

export const proofSchema = z.strictObject({
  kind: z.literal("proof"),
  note: z.string(),
  generatedAt: z.string(),
  gitCommit: z.string(),
  sources: z.record(z.string(), z.string()),
  runs: z.array(runSchema),
});

export type Proof = z.infer<typeof proofSchema>;
export type ProofTx = z.infer<typeof txSchema>;
export type ProofRun = z.infer<typeof runSchema>;

export const PROOF: Proof = proofSchema.parse(raw);

export type CellPart = { readonly kind: "text"; readonly text: string } | { readonly kind: "tx"; readonly tx: ProofTx };

export function cellParts(cell: string, txs: readonly ProofTx[]): CellPart[] {
  const parts: CellPart[] = [];
  let rest = cell;
  for (;;) {
    const match = /0x[0-9a-fA-F]{64}/.exec(rest);
    if (match === null) break;
    if (match.index > 0) parts.push({ kind: "text", text: rest.slice(0, match.index) });
    const tx = txs.find((candidate) => candidate.hash.toLowerCase() === match[0].toLowerCase());
    parts.push(tx === undefined ? { kind: "text", text: match[0] } : { kind: "tx", tx });
    rest = rest.slice(match.index + match[0].length);
  }
  if (rest.length > 0) parts.push({ kind: "text", text: rest });
  return parts;
}
