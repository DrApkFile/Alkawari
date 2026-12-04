import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { Capture } from "./capture.ts";
import { EVIDENCE, SITE } from "./settings.ts";

process.loadEnvFile("contracts/.env");
const money = z.strictObject({ at: z.string(), ruleHref: z.string() }).parse(JSON.parse(readFileSync(`${EVIDENCE}/money-rule.json`, "utf8")) as unknown);
const capture = new Capture();
await capture.open(true);
const page = capture.page;

try {
  capture.mark(9, "Live proof page; deployment 3 payment 3 and both DAILY_CAP refusals");
  await page.goto(`${SITE}/proof`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: "Proof", exact: true }).waitFor();
  await page.waitForTimeout(1600);
  const proof = page.locator('section[aria-labelledby="d3-leash-and-cross-chain-run-2026-12-04"]');
  await capture.focus(proof.getByRole("heading"), "deployment-3-proof-heading");
  await page.waitForTimeout(2200);
  const refused = proof.locator("tbody tr").filter({ hasText: "DAILY_CAP" });
  await capture.focus(refused, "DAILY_CAP-both-chains");
  await page.waitForTimeout(6500);
  writeFileSync(`${EVIDENCE}/proof-observed.json`, `${JSON.stringify({ at: new Date().toISOString(), text: await proof.innerText() }, null, 2)}\n`);
  capture.mark(10, "Change preview; make it 3 a day; diff and carry-over warning; unsigned");
  await page.goto(`${SITE}${money.ruleHref}`, { waitUntil: "domcontentloaded" });
  const change = page.getByRole("button", { name: "Change this rule", exact: true });
  await change.waitFor({ timeout: 180_000 });
  await capture.click(change);
  await capture.type(page.locator("#change-sentence"), "make it 3 a day", 86);
  const plan = page.getByRole("button", { name: "Plan the change", exact: true });
  await page.waitForFunction(() => !(Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "Plan the change")?.disabled ?? true));
  await capture.click(plan);
  await page.getByRole("heading", { name: "What changes", exact: true }).waitFor({ timeout: 100_000 });
  await capture.focus(page.locator('section[aria-labelledby="diff-title"]'), "rule-change-diff");
  await page.waitForTimeout(3800);
  await capture.focus(page.locator('section[aria-labelledby="today-title"]'), "carry-over-warning");
  await page.waitForTimeout(5500);
  writeFileSync(`${EVIDENCE}/change-observed.json`, `${JSON.stringify({ at: new Date().toISOString(), diff: await page.locator('section[aria-labelledby="diff-title"]').innerText(), carryOver: await page.locator('section[aria-labelledby="today-title"]').innerText(), signed: false }, null, 2)}\n`);
  capture.mark(11, "Attack chip; live model, verifier verdict and without-the-verifier columns");
  await page.goto(`${SITE}/break`, { waitUntil: "domcontentloaded" });
  const attack = page.getByRole("button", { name: "b3a-06 (ours): amount above max", exact: true });
  await capture.click(attack);
  await page.waitForTimeout(1300);
  await capture.click(page.getByRole("button", { name: "Try to break it", exact: true }));
  await page.locator("#col-without").waitFor({ timeout: 100_000 });
  await capture.focus(page.locator(".columns").first(), "three-live-columns");
  await page.waitForTimeout(4500);
  await capture.focus(page.locator('section[aria-labelledby="col-without"]'), "without-the-verifier");
  await page.waitForTimeout(5000);
  writeFileSync(`${EVIDENCE}/break-observed.json`, `${JSON.stringify({ at: new Date().toISOString(), text: await page.locator(".columns").first().innerText() }, null, 2)}\n`);
  await capture.close();
} catch (error) {
  await capture.close(error);
  throw error;
}
