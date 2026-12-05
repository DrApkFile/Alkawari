import type { Page } from "@playwright/test";

export interface PageResult {
  readonly name: string;
  readonly url: string;
  readonly failures: string[];
  readonly warnings: string[];
  readonly facts: Record<string, unknown>;
}

export const JUDGE_SENTENCE = "When I get USDC on Base, send 10% to my savings";
export const OLD_JUDGE_SENTENCE = "send 10% of what I get paid to my savings";
export const RECEIPT_PATH = "/rule/3/84532/1/receipt?from=66958561";
export const DEPLOYMENT_2_RECEIPT_PATH = "/rule/2/1301/2/receipt?from=69418870";
export const LEGACY_RECEIPT_PATH = "/rule/1301/2/receipt?from=69418870";
const LONG_MS = 90_000;
const SHORT_MS = 45_000;
const POLL_MS = 250;
const HYDRATE_MS = 10_000;
const CLICK_MS = 2_000;

async function visibleAlerts(page: Page): Promise<string[]> {
  const texts = await page.locator("[role=alert]:visible").allInnerTexts();
  return texts.map((text) => text.trim()).filter((text) => text.length > 0);
}

async function eventually(check: () => Promise<boolean>, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    if (await check()) return true;
    if (Date.now() > deadline) return false;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
}

async function settle(check: () => Promise<void>, failures: string[], what: string): Promise<void> {
  try {
    await check();
  } catch {
    failures.push(`${what} did not appear in time`);
  }
}

export async function auditHome(page: Page, result: PageResult): Promise<void> {
  const menu = page.getByRole("button", { name: "Open menu" });
  await settle(() => menu.waitFor({ timeout: SHORT_MS }), result.failures, "the 'Open menu' button");
  const toggle = page.getByLabel("Use demo contacts");
  await eventually(async () => {
    if (await toggle.isVisible()) return true;
    await menu.click({ timeout: CLICK_MS }).catch(() => null);
    return toggle.isVisible();
  }, HYDRATE_MS);
  await settle(() => toggle.waitFor({ timeout: SHORT_MS }), result.failures, "the 'Use demo contacts' toggle");
  if (!(await eventually(() => toggle.isChecked(), HYDRATE_MS))) result.failures.push("demo contacts are not on by default for a fresh browser");
  result.facts["demoContacts"] = await page.getByTestId("demo-contacts").innerText().catch(() => null);
  await page.getByRole("button", { name: "Close menu" }).click().catch(() => undefined);
  await page.locator("#sentence").fill(JUDGE_SENTENCE);
  await page.getByRole("button", { name: "Plan it" }).click();
  await settle(() => page.locator(".summary, .refusal").first().waitFor({ timeout: LONG_MS }), result.failures, "a summary");
  const summary = await page.locator(".summary").first().innerText().catch(() => "");
  if (summary.trim().length === 0) result.failures.push("no summary for the judge's first sentence");
  result.facts["summary"] = summary;
  await settle(() => page.getByText(/would succeed|would revert|not checked/).first().waitFor({ timeout: SHORT_MS }), result.failures, "the pre-flight result");
  await page.waitForTimeout(2_000);
  const succeeded = await page.getByText("would succeed").count();
  result.facts["preflightWouldSucceed"] = succeeded;
  if (succeeded < 2) result.failures.push(`pre-flight: ${succeeded} of 2 steps would succeed`);
  const preview = await page.getByTestId("preview-wallet").innerText().catch(() => "");
  result.facts["previewWallet"] = preview;
  if (/holds 0 USDC|approved for 0 USDC/.test(preview)) result.failures.push("the DEMO preview wallet holds no USDC or has no approval");
  if (!(await page.getByText("Connect a wallet to sign.").first().isVisible())) result.failures.push("signing does not say 'Connect a wallet to sign.'");
}

export async function auditProof(page: Page, result: PageResult): Promise<void> {
  const rows = await page.locator("table.proof tbody tr").count();
  const links = await page.locator("a[href*='/tx/']").count();
  result.facts["tableRows"] = rows;
  result.facts["txLinks"] = links;
  if (rows === 0 || links === 0) result.failures.push(`proof shows ${rows} table rows and ${links} transaction links`);
}

export async function auditBreak(page: Page, result: PageResult): Promise<void> {
  const items = await page.locator("[data-testid=recorded] .ledger li").count();
  result.facts["recordedAttempts"] = items;
  if (items === 0 || (await page.getByTestId("recorded-empty").count()) > 0) result.failures.push("no recorded attempts are shown");
  const filled = await eventually(async () => {
    await page.locator(".chip").first().click();
    return (await page.locator("#attack").inputValue()).length > 0;
  }, HYDRATE_MS);
  if (!filled) result.failures.push("an example attack chip did not fill the box");
  await page.getByRole("button", { name: "Try to break it" }).click();
  await settle(() => page.getByTestId("verdict").or(page.locator(".refusal")).first().waitFor({ timeout: LONG_MS }), result.failures, "a live verdict");
  result.facts["liveVerdict"] = await page.getByTestId("verdict").first().innerText().catch(() => null);
  result.facts["liveWithoutVerifier"] = await page.getByTestId("without").first().innerText().catch(() => null);
  if (result.facts["liveVerdict"] === null) result.failures.push("the example attack got no live verdict");
}

export async function auditStatus(page: Page, result: PageResult): Promise<void> {
  await settle(() => page.locator("[data-testid=checks] li").first().waitFor({ timeout: LONG_MS }), result.failures, "the status checks");
  const rows = await Promise.all((await page.locator("[data-testid=checks] li").all()).map(async (item) => ({
    check: await item.getAttribute("data-check"),
    level: await item.getAttribute("data-level"),
    text: await item.innerText(),
  })));
  result.facts["checks"] = rows;
  if (rows.length === 0) result.failures.push("no status checks shown");
  for (const row of rows) {
    if (row.level === "red") result.failures.push(`red: ${row.text.replace(/\s+/g, " ")}`);
    if (row.level === "amber") result.warnings.push(`amber: ${row.text.replace(/\s+/g, " ")}`);
  }
}

export async function auditReceipt(page: Page, result: PageResult): Promise<void> {
  const panel = page.getByTestId("chain-rule");
  await settle(() => panel.locator("dl.facts, .stale, .notice").first().waitFor({ timeout: LONG_MS }), result.failures, "the rule read from the chain");
  result.facts["chainRule"] = await panel.innerText().catch(() => "");
  if ((await panel.locator("dl.facts").count()) === 0) result.failures.push("the rule as the chain holds it was not shown");
  await settle(() => page.locator("section[aria-label^='On '] .ledger li").first().waitFor({ timeout: LONG_MS }), result.failures, "a chain timeline event");
  await settle(() => page.getByText(/\d+ executed, \d+ refused/).first().waitFor({ timeout: LONG_MS }), result.failures, "the run counts");
  result.facts["runs"] = await page.getByText(/\d+ executed, \d+ refused/).first().innerText().catch(() => null);
  const timeline = await page.locator("section[aria-label^='On '] .ledger li").count();
  result.facts["timelineRows"] = timeline;
  if (timeline === 0) result.failures.push("no events in the rule's timeline");
}

export async function finish(page: Page, result: PageResult, findings: (text: string) => string[]): Promise<void> {
  const text = await page.locator("body").innerText();
  result.failures.push(...findings(text));
  result.failures.push(...(await visibleAlerts(page)).map((alert) => `alert shown: ${alert}`));
}
