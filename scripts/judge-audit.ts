import { execFileSync } from "node:child_process";
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "@playwright/test";
import { DEMO_ADDRESS_BOOK } from "../app/src/lib/break/demo.ts";
import { PREVIEW_OWNER } from "../app/src/lib/preview.ts";
import { auditBreak, auditHome, auditProof, auditReceipt, auditStatus, DEPLOYMENT_2_RECEIPT_PATH, finish, JUDGE_SENTENCE, LEGACY_RECEIPT_PATH, RECEIPT_PATH, type PageResult } from "./judge-audit/pages.ts";
import { auditLanding } from "./judge-audit/landing.ts";
import { evidenceName, textFindings } from "./judge-audit/rules.ts";

const ROOT = fileURLToPath(new URL("../", import.meta.url));
const VIEWPORT = { width: 390, height: 844 };
const NAV_TIMEOUT_MS = 90_000;

function newResult(name: string, url: string): PageResult {
  return { name, url, failures: [], warnings: [], facts: {} };
}

async function auditPage(page: Page, base: string, name: string, path: string, check: (page: Page, result: PageResult) => Promise<void>): Promise<PageResult> {
  const result = newResult(name, `${base}${path}`);
  try {
    const response = await page.goto(result.url, { timeout: NAV_TIMEOUT_MS, waitUntil: "domcontentloaded" });
    if (response === null || !response.ok()) result.failures.push(`HTTP ${response?.status().toString() ?? "no response"}`);
    await check(page, result);
    await finish(page, result, textFindings);
  } catch (error) {
    result.failures.push(`audit error: ${error instanceof Error ? error.message.split("\n")[0] ?? "" : String(error)}`);
  }
  return result;
}

async function auditPlanApi(base: string): Promise<PageResult> {
  const result = newResult("/api/plan with demo contacts", `${base}/api/plan`);
  const reply = await fetch(result.url, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ sentence: JUDGE_SENTENCE, connectedAddress: PREVIEW_OWNER, addressBook: DEMO_ADDRESS_BOOK }),
  });
  const body = (await reply.json()) as { status?: string; summary?: string; code?: string; message?: string };
  result.facts["httpStatus"] = reply.status;
  result.facts["status"] = body.status ?? null;
  result.facts["summary"] = body.summary ?? null;
  if (body.status !== "verified" || (body.summary ?? "").length === 0) result.failures.push(`not a verified plan: ${body.code ?? body.status ?? "?"} ${body.message ?? ""}`.trim());
  result.failures.push(...textFindings(body.summary ?? ""));
  return result;
}

async function auditStatusApi(base: string): Promise<PageResult> {
  const result = newResult("/api/status", `${base}/api/status`);
  const body = (await (await fetch(result.url)).json()) as { checks?: { id: string; level: string; value: string; reason: string }[] };
  const checks = body.checks ?? [];
  result.facts["checks"] = checks.map((check) => `${check.id}: ${check.level}, ${check.value}`);
  if (checks.length === 0) result.failures.push("no checks");
  for (const check of checks) {
    if (check.value.length === 0 || check.reason.length === 0) result.failures.push(`${check.id} is blank`);
    if (check.level === "red") result.failures.push(`${check.id} red: ${check.reason}`);
    if (check.level === "amber") result.warnings.push(`${check.id} amber: ${check.reason}`);
    result.failures.push(...textFindings(check.value));
  }
  return result;
}

async function guarded(name: string, url: string, run: () => Promise<PageResult>): Promise<PageResult> {
  try {
    return await run();
  } catch (error) {
    const result = newResult(name, url);
    result.failures.push(`audit error: ${error instanceof Error ? error.message : String(error)}`);
    return result;
  }
}

async function auditLegacyRedirect(base: string): Promise<PageResult> {
  const result = newResult("old rule link redirects to deployment 2", `${base}${LEGACY_RECEIPT_PATH}`);
  const response = await fetch(`${base}${LEGACY_RECEIPT_PATH}`, { redirect: "manual" });
  const location = response.headers.get("location");
  result.facts["status"] = response.status;
  result.facts["location"] = location;
  if (location === null || !location.endsWith(DEPLOYMENT_2_RECEIPT_PATH)) result.failures.push(`expected a redirect to ${DEPLOYMENT_2_RECEIPT_PATH}, got ${response.status} ${location ?? "no location"}`);
  return result;
}

async function main() {
  const base = (process.argv[2] ?? "").replace(/\/$/, "");
  if (!/^https?:\/\//.test(base)) throw new Error("usage: npx tsx scripts/judge-audit.ts <base URL>");
  const startedAt = new Date();
  const browser = await chromium.launch();
  const pages: PageResult[] = [];
  try {
    const fresh = async (name: string, path: string, check: (page: Page, result: PageResult) => Promise<void>) => {
      const context = await browser.newContext({ viewport: VIEWPORT });
      pages.push(await auditPage(await context.newPage(), base, name, path, check));
      await context.close();
    };
    await fresh("landing page", "/", auditLanding);
    await fresh("rule writer", "/app", auditHome);
    pages.push(await guarded("/api/plan with demo contacts", `${base}/api/plan`, () => auditPlanApi(base)));
    await fresh("/proof", "/proof", auditProof);
    await fresh("/break", "/break", auditBreak);
    await fresh("/status", "/status", auditStatus);
    pages.push(await guarded("/api/status", `${base}/api/status`, () => auditStatusApi(base)));
    await fresh("receipt: deployment 3 Base rule 1", RECEIPT_PATH, auditReceipt);
    await fresh("receipt: deployment 2 Unichain rule 2 (v2 decoder)", DEPLOYMENT_2_RECEIPT_PATH, auditReceipt);
    pages.push(await guarded("old rule link redirects to deployment 2", `${base}${LEGACY_RECEIPT_PATH}`, () => auditLegacyRedirect(base)));
  } finally {
    await browser.close();
  }
  const ok = pages.every((page) => page.failures.length === 0);
  const gitCommit = execFileSync("git", ["rev-parse", "HEAD"], { cwd: ROOT, encoding: "utf8" }).trim();
  const record = { kind: "judge-audit", baseUrl: base, gitCommit, startedAt: startedAt.toISOString(), finishedAt: new Date().toISOString(), viewport: VIEWPORT, ok, pages };
  const out = `${ROOT}evidence/${evidenceName(startedAt)}`;
  writeFileSync(out, `${JSON.stringify(record, null, 2)}\n`);
  for (const page of pages) {
    process.stdout.write(`${page.failures.length === 0 ? "PASS" : "FAIL"} ${page.name}${page.warnings.length > 0 ? ` (${page.warnings.length} warning)` : ""}\n`);
    for (const failure of page.failures) process.stdout.write(`  - ${failure}\n`);
    for (const warning of page.warnings) process.stdout.write(`  ~ ${warning}\n`);
  }
  process.stdout.write(`${ok ? "PASS" : "FAIL"}: wrote ${out}\n`);
  process.exitCode = ok ? 0 : 1;
}

await main();
