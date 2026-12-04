import { mkdirSync, writeFileSync } from "node:fs";
import { planResponseSchema } from "../../app/src/lib/planApi.ts";
import { contacts, EVIDENCE, recorderAccount, SENTENCES, SITE } from "./settings.ts";

mkdirSync(EVIDENCE, { recursive: true });
const session = new Date().toISOString().replaceAll(":", "-");
const account = recorderAccount();
const results = [];

for (const [kind, sentence] of Object.entries(SENTENCES)) {
  const request = { sentence, connectedAddress: account.address, addressBook: contacts() };
  const requestedAt = new Date().toISOString();
  const reply = await fetch(`${SITE}/api/plan`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(request),
    signal: AbortSignal.timeout(90_000),
  });
  const raw: unknown = await reply.json();
  const response = planResponseSchema.parse(raw);
  results.push({ kind, requestedAt, receivedAt: new Date().toISOString(), httpStatus: reply.status, request, response });
  writeFileSync(`${EVIDENCE}/plan-check-${session}.json`, `${JSON.stringify(results, null, 2)}\n`);
  console.log(JSON.stringify({ kind, httpStatus: reply.status, response }));
}

if (results.some((result) => result.response.status !== "verified")) process.exitCode = 1;
