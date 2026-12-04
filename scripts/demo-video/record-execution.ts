import { readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import { Capture } from "./capture.ts";
import { EVIDENCE, SITE } from "./settings.ts";

process.loadEnvFile("contracts/.env");
const rule = z.strictObject({ at: z.string(), ruleHref: z.string() }).parse(JSON.parse(readFileSync(`${EVIDENCE}/money-rule.json`, "utf8")) as unknown);
const capture = new Capture();
await capture.open(true);
const page = capture.page;

try {
  await page.goto(`${SITE}${rule.ruleHref}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /Rule \d+ on Unichain Sepolia/ }).waitFor();
  await page.getByText("Watching", { exact: true }).waitFor({ timeout: 180_000 });
  capture.mark(5, "Payer sends Base USDC; live Unichain execution appears");
  await capture.focus(page.getByRole("region", { name: "On Unichain Sepolia", exact: true }), "execution-before-trigger");
  await page.screenshot({ path: `${EVIDENCE}/execution-ready.png` });
  writeFileSync(`${EVIDENCE}/payer-checkpoint.json`, `${JSON.stringify({ at: new Date().toISOString(), phase: "recording_waiting_for_payer", ruleHref: rule.ruleHref, session: capture.session }, null, 2)}\n`);
  console.log("READY_FOR_PAYER: recording the live rule page; send 500000 Base USDC units to the recorder now");
  const executed = page.getByText("Executed (RuleExecuted)", { exact: true });
  await executed.waitFor({ timeout: 1_800_000 });
  await capture.focus(executed, "executed-on-unichain");
  await page.waitForTimeout(6500);
  const timeline = page.getByRole("region", { name: "On Unichain Sepolia", exact: true });
  writeFileSync(`${EVIDENCE}/execution-observed.json`, `${JSON.stringify({ at: new Date().toISOString(), ruleHref: rule.ruleHref, text: await timeline.innerText(), links: await timeline.locator("a").evaluateAll((links) => links.map((link) => { if (!(link instanceof HTMLAnchorElement)) throw new Error("Expected a transaction anchor"); return { text: link.textContent, href: link.href }; })) }, null, 2)}\n`);
  await capture.close();
} catch (error) {
  await capture.close(error);
  throw error;
}
