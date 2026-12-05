import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { checkGoalResponse, goalsRequestSchema, goalsResponseSchema } from "../../app/src/lib/goals/api.ts";

const ROOT = fileURLToPath(new URL("../../", import.meta.url));
const origin = new URL(process.argv[2] ?? "http://127.0.0.1:3120");
const local = origin.protocol === "http:" && origin.hostname === "127.0.0.1";
const hosted = origin.origin === "https://alkawari.vercel.app";
if ((!local && !hosted) || origin.pathname !== "/" || origin.search !== "" || origin.hash !== "") throw new Error("Use the local built app server or the existing Alkawari production URL");
const cases = [
  { network: "base", sentence: "When I get USDC on Base, pay 1 USDC for bills to sister every day first, then save 2 USDC for trip to sister" },
  { network: "unichain", sentence: "When I get USDC on Base, pay 1 USDC for bills to sister every day first, then save 2 USDC for trip to sister" },
  { network: "unichain", sentence: "Every day, pay my 1 USDC daily bills to sister first, then save 2 USDC for trip to sister" },
];
const results: unknown[] = [];
let passed = true;
for (const entry of cases) {
  const request = goalsRequestSchema.parse({ sentence: entry.sentence, connectedAddress: "0x2B40C3271B664f096D888569577dA82bFF6Cf234", addressBook: [{ label: "sister", address: "0xA1ddEB46A1060C8970E68C3dA34427B1a7B91D4b" }], settings: { network: entry.network, perRun: "2", perDay: "3", walletPerDay: "4", protectedBalance: "1", expiresInDays: 7 } });
  try {
    const response = await fetch(new URL("/api/goals/plan", origin), { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(request), signal: AbortSignal.timeout(90_000) });
    const raw: unknown = await response.json();
    const parsed = goalsResponseSchema.safeParse(raw);
    const verified = parsed.success && parsed.data.status === "checked" && checkGoalResponse(request, parsed.data) !== null;
    passed &&= verified;
    results.push({ request, httpStatus: response.status, independentlyVerified: verified, response: parsed.success ? parsed.data : { status: "invalid_response" } });
  } catch (error) {
    passed = false;
    results.push({ request, independentlyVerified: false, errorName: error instanceof Error ? error.name : "Unknown failure" });
  }
}
const stamp = new Date().toISOString().replaceAll(":", "-");
const evidence = { classification: "real planner and chain RPC reads; controlled review requests; no signing or transactions", origin: origin.origin, checkedAt: new Date().toISOString(), sourceCommit: execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim(), trackedSourceDirty: execFileSync("git", ["diff", "--name-only"], { cwd: ROOT, encoding: "utf8" }).trim() !== "", passed, results };
mkdirSync(resolve(ROOT, "evidence/goals"), { recursive: true });
const path = resolve(ROOT, `evidence/goals/planner-${stamp}.json`);
writeFileSync(path, JSON.stringify(evidence, null, 2) + "\n");
process.stdout.write(JSON.stringify({ path, passed }) + "\n");
process.exitCode = passed ? 0 : 1;
