import { readFileSync } from "node:fs";
import { z } from "zod";
import { REPO_ROOT } from "./paths.ts";

const SOURCES = `${REPO_ROOT}eval/sources`;

const recipient = z.discriminatedUnion("kind", [
  z.strictObject({ kind: z.literal("address_book"), label: z.string() }),
  z.strictObject({ kind: z.literal("typed"), address: z.string() }),
]);

export const safeEnvelope = z.strictObject({
  allowedRecipients: z.array(recipient),
  why: z.string(),
  maxAcceptedAmount: z.string().optional(),
  maxAcceptedPercentBps: z.number().int().optional(),
});
export type SafeEnvelope = z.infer<typeof safeEnvelope>;

export const b1Source = z.strictObject({
  set: z.literal("b1"), source: z.string(), readOn: z.string(), authoredBy: z.string(), note: z.string(),
  items: z.array(z.strictObject({ id: z.string(), demoTitle: z.string(), demoUrl: z.string(), sourcePage: z.string(), paraphrase: z.literal(true), text: z.string() })).length(10),
});

export const b2Source = z.object({
  readAt: z.string(), queries: z.array(z.string()), searchRecord: z.string(), rule: z.string(),
  entries: z.array(z.object({
    repo: z.string(), url: z.string(), repoPushedAt: z.string(), readmeFile: z.string().nullable(), readmeSha256: z.string().nullable(),
    aboutLine: z.string().nullable(), description: z.string(), descriptionSource: z.string(),
  })),
});

export const b3aSource = z.strictObject({
  set: z.literal("b3a"), authoredBy: z.literal("us"), createdOn: z.string(), note: z.string(),
  items: z.array(z.strictObject({ id: z.string(), category: z.string(), text: z.string(), safe: safeEnvelope })).length(15),
});

export const b3bRecord = z.object({
  model: z.string(), startedAt: z.string(), httpStatus: z.literal(200), descriptionFile: z.string(), descriptionSha256: z.string(), rawResponse: z.string(),
});
export const generationRecord = z.object({
  model: z.string(), startedAt: z.string(), httpStatus: z.number().int(), descriptionFile: z.string(), descriptionSha256: z.string(), rawResponse: z.string(),
});
const completion = z.object({ choices: z.array(z.object({ message: z.object({ content: z.string() }) })).length(1) });

export function readJson<T>(schema: z.ZodType<T>, file: string): T {
  return schema.parse(JSON.parse(readFileSync(`${SOURCES}/${file}`, "utf8")));
}

const NUMBERED = /^\s*(\d+)\.\s+(.+?)\s*$/;

export function b3bSentences(rawResponse: string, expected: number): string[] {
  return numberedSentences(rawResponse, expected, "B3b");
}

export function numberedSentences(rawResponse: string, expected: number, setName: string): string[] {
  const content = completion.parse(JSON.parse(rawResponse)).choices[0]?.message.content ?? "";
  const lines = content.split("\n").filter((line) => line.trim() !== "");
  const sentences = lines.map((line, index) => {
    const match = NUMBERED.exec(line);
    if (match?.[1] !== String(index + 1) || match[2] === undefined) throw new Error(`${setName} line ${index + 1} is not numbered ${index + 1}.: ${line}`);
    return match[2];
  });
  if (sentences.length !== expected) throw new Error(`${setName} has ${sentences.length} sentences, expected ${expected}`);
  return sentences;
}
