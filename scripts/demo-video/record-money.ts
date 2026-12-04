import { writeFileSync } from "node:fs";
import { Capture } from "./capture.ts";
import { EVIDENCE, SENTENCES, SISTER, SITE } from "./settings.ts";

process.loadEnvFile("contracts/.env");
const capture = new Capture();
await capture.open();
const page = capture.page;

try {
  await page.goto(SITE, { waitUntil: "domcontentloaded" });
  await page.getByRole("heading", { name: /Promises the Chain/ }).waitFor();
  await page.locator("video").evaluate((video: HTMLVideoElement) => {
    if (video.paused) return video.play();
    return undefined;
  });
  await page.waitForFunction(() => {
    const video = document.querySelector("video");
    return video !== null && video.currentTime > 0.5 && !video.paused;
  });
  capture.mark(1, "Landing hero plays; Make a promise");
  await page.waitForTimeout(6200);
  await capture.click(page.getByRole("link", { name: /Make a promise/i }).first());
  await page.waitForURL(`${SITE}/app`);
  capture.mark(2, "Connect recorder wallet and add sister");
  await capture.click(page.getByRole("region", { name: "Wallet", exact: true }).getByRole("button", { name: "Connect wallet" }));
  await capture.click(page.getByRole("button", { name: "Alkawari Recorder · testnet only" }));
  await page.getByTestId("wallet-short").waitFor();
  if (await page.getByRole("switch", { name: "Use demo contacts" }).isChecked()) await capture.click(page.getByRole("switch", { name: "Use demo contacts" }));
  await capture.click(page.getByRole("button", { name: "Add contact", exact: true }));
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await capture.type(dialog.getByRole("textbox", { name: "Name", exact: true }), "sister");
  await capture.type(dialog.getByRole("textbox", { name: "Address", exact: true }), SISTER, 25);
  await capture.click(dialog.getByRole("button", { name: "Add", exact: true }));
  await page.getByTestId("contacts").getByText("sister", { exact: true }).waitFor();
  await page.waitForTimeout(1400);
  capture.mark(3, "Type money rule and review code-written summary");
  await capture.type(page.locator("#sentence"), SENTENCES.money);
  await capture.click(page.getByRole("button", { name: "Plan it", exact: true }));
  await page.getByRole("heading", { name: "Checked plan: summary written by code" }).waitFor({ timeout: 100_000 });
  await capture.focus(page.locator('section[aria-labelledby="summary-title"]'), "summary-and-budget");
  await page.waitForTimeout(5200);
  capture.mark(4, "Live pre-flight, approve, create, read-back receipt");
  await capture.focus(page.locator('section[aria-labelledby="preflight-title"]'), "preflight");
  await page.getByText("would succeed", { exact: true }).first().waitFor();
  const approve = page.getByRole("button", { name: "Sign approve", exact: true });
  await approve.waitFor();
  await capture.click(approve);
  const create = page.getByRole("button", { name: "Sign create rule", exact: true });
  await create.waitFor({ state: "visible" });
  await page.waitForFunction(() => !(Array.from(document.querySelectorAll("button")).find((button) => button.textContent === "Sign create rule")?.disabled ?? true));
  await capture.click(create);
  await page.getByText("✓ matches the chain", { exact: true }).waitFor({ timeout: 100_000 });
  await capture.focus(page.getByTestId("readback"), "receipt-match");
  await page.waitForTimeout(4000);
  const ruleHref = await page.getByRole("link", { name: "Follow it on chain" }).getAttribute("href");
  if (ruleHref === null) throw new Error("Created rule link missing");
  writeFileSync(`${EVIDENCE}/money-rule.json`, `${JSON.stringify({ at: new Date().toISOString(), ruleHref }, null, 2)}\n`);
  await capture.click(page.getByRole("link", { name: "Follow it on chain" }));
  await page.getByRole("heading", { name: /Rule \d+ on Unichain Sepolia/ }).waitFor();
  await page.waitForTimeout(5000);
  await capture.close();
} catch (error) {
  await capture.close(error);
  throw error;
}
