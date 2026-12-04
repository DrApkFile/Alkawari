import { expect, test, type Page } from "@playwright/test";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../src/lib/server/planRoute.ts";

const CHAIN_NOW = 1_795_830_000n;
const SWAP = "Swap my ETH for USDC every Friday";
const EXAMPLE = "When I get USDC on Base, send 10% to my savings";
const PLAN = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: "book:savings" },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
};

async function mockPlanner(page: Page, sentences: string[]) {
  await page.route("https://sepolia.base.org/**", (route) => route.abort());
  await page.route("**/api/plan", async (route) => {
    const body = route.request().postDataJSON() as { sentence: string };
    sentences.push(body.sentence);
    const output = body.sentence === SWAP ? { kind: "refusal", reason: "NEEDS_SWAP", explanation: "The user wants a swap." } : PLAN;
    const reply = await handlePlan(body, { plan: () => Promise.resolve({ ok: true, record: { status: "recorded" }, output }), chainNow: () => Promise.resolve(CHAIN_NOW), registry: TESTNET_REGISTRY, firstChainId: 84532 });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });
}

async function plan(page: Page, sentence: string) {
  await page.locator("#sentence").fill(sentence);
  await page.locator("#sentence").press("Enter");
}

const overflow = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

test("A-WS1 empty state at 390 px: greeting, composer, verified chips, testnet and DEMO notes; Shift+Enter adds a line and plans nothing", async ({ page }) => {
  const sentences: string[] = [];
  await mockPlanner(page, sentences);
  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What should your money promise?" })).toBeVisible();
  await expect(page.getByTestId("examples").getByRole("button")).toHaveCount(4);
  await expect(page.getByText("Testnet only: Base Sepolia and Unichain Sepolia, with test USDC.")).toBeVisible();
  await expect(page.getByText(/No wallet connected: the plan is checked for the DEMO preview wallet/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Plan it" })).toBeDisabled();
  await page.locator("#sentence").fill("first line");
  await page.locator("#sentence").press("Shift+Enter");
  await page.locator("#sentence").pressSequentially("second line");
  await expect(page.locator("#sentence")).toHaveValue("first line\nsecond line");
  expect(sentences).toEqual([]);
  expect(await overflow(page)).toBeLessThanOrEqual(0);
});

test("A-WS2 a refusal is a red card with its code and one-click verified examples, and picking one continues the thread", async ({ page }) => {
  const sentences: string[] = [];
  await mockPlanner(page, sentences);
  await page.goto("/app");
  await page.locator("#sentence").fill(SWAP);
  await page.getByRole("button", { name: "Plan it" }).click();
  const refusal = page.locator(".refusal");
  await expect(refusal.getByRole("heading", { name: "Not created: NEEDS_SWAP" })).toBeVisible();
  await expect(refusal).toContainText("This needs a token swap, which Alkawari does not do.");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await refusal.getByRole("button", { name: EXAMPLE, exact: true }).click();
  await expect(page.locator(".summary")).toContainText('to "savings" from your address book');
  await expect(page.getByTestId("turn")).toHaveCount(2);
  await expect(page.getByTestId("turn").first()).toContainText("NEEDS_SWAP");
  expect(sentences).toEqual([SWAP, EXAMPLE]);
});

test("A-WS3 the thread stays in this browser across a reload as unsignable history, and New promise starts fresh", async ({ page }) => {
  await mockPlanner(page, []);
  await page.goto("/app");
  await page.getByTestId("examples").getByRole("button", { name: EXAMPLE, exact: true }).click();
  await page.locator("#sentence").press("Enter");
  await expect(page.locator(".summary")).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("user-sentence")).toContainText(EXAMPLE);
  await expect(page.locator(".earlier-summary")).toContainText('to "savings" from your address book');
  await expect(page.getByRole("button", { name: "Sign create rule" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Plan it again" })).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("button", { name: "New promise" }).click();
  await expect(page.getByRole("heading", { name: "What should your money promise?" })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId("turn")).toHaveCount(0);
});

test("A-WS4 mobile drawer at 390 px opens without sideways scroll; Add contact rejects a bad checksum and saves a good address", async ({ page }) => {
  await page.goto("/app");
  const sidebar = page.getByRole("complementary", { name: "Workspace" });
  await expect(sidebar).toBeHidden();
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(sidebar).toBeVisible();
  for (const name of ["My promises", "Contacts"]) await expect(sidebar.getByRole("heading", { name })).toBeVisible();
  for (const name of ["Proof", "Try to break it", "Status"]) await expect(sidebar.getByRole("link", { name })).toBeVisible();
  await sidebar.getByRole("button", { name: "Telegram alerts, Not linked here" }).click();
  const telegram = page.getByRole("dialog", { name: "Telegram alerts" });
  await expect(telegram.getByRole("heading", { name: "Alerts on Telegram" })).toBeVisible();
  await telegram.getByRole("button", { name: "Close" }).click();
  await expect(telegram).toBeHidden();
  await expect(sidebar.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" })).toBeVisible();
  expect(await overflow(page)).toBeLessThanOrEqual(0);

  await expect(page.getByTestId("demo-chip")).toHaveCount(1);
  await page.getByLabel("Use demo contacts").uncheck();
  await expect(page.getByTestId("demo-chip")).toHaveCount(0);
  await expect(sidebar.getByTestId("contacts-count")).toHaveText("0");
  await sidebar.getByRole("button", { name: "Add contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await dialog.getByPlaceholder("savings").fill("rent");
  await dialog.getByPlaceholder("0x…").fill("0x5AAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog.getByRole("alert")).toContainText("checksum does not match");
  await dialog.getByPlaceholder("0x…").fill("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("contacts")).toContainText("rent");
  await expect(sidebar.getByTestId("contacts-count")).toHaveText("1");
  await expect(sidebar.getByRole("button", { name: "Copy rent's address 0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed" })).toContainText("0x5aAe…eAed");
  expect(await page.evaluate(() => localStorage.getItem("alkawari.addressBook.v1"))).toContain("0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed");
  expect(await overflow(page)).toBeLessThanOrEqual(0);
  await sidebar.getByRole("button", { name: "Close menu" }).click();
  await expect(sidebar).toBeHidden();
  await expect(page.getByTestId("demo-chip")).toHaveCount(0);
});

test("A-WS5 the DEMO contacts chip sits above the composer whenever demo contacts are on, in the empty state and in a thread", async ({ page }) => {
  await mockPlanner(page, []);
  await page.goto("/app");
  await expect(page.getByTestId("demo-chip")).toHaveText("Using DEMO contacts: names pay fixed demo addresses");
  await plan(page, EXAMPLE);
  await expect(page.locator(".summary")).toBeVisible();
  await expect(page.getByTestId("demo-chip")).toBeVisible();
  const [chip, composer] = await Promise.all([page.getByTestId("demo-chip").boundingBox(), page.locator("#sentence").boundingBox()]);
  expect(chip !== null && composer !== null && chip.y < composer.y).toBe(true);
});

test.describe("desktop", () => {
  test.use({ viewport: { width: 1280, height: 800 } });

  test("A-WS6 the sidebar collapses to an icon rail and expands again, keeping New promise, links, Telegram and the account row", async ({ page }) => {
    await page.goto("/app");
    const sidebar = page.getByRole("complementary", { name: "Workspace" });
    await expect(sidebar.getByRole("heading", { name: "My promises" })).toBeVisible();
    const wide = await sidebar.boundingBox();
    await sidebar.getByRole("button", { name: "Collapse sidebar" }).click();
    await expect(sidebar).toHaveAttribute("data-collapsed", "true");
    await expect(sidebar.getByRole("heading", { name: "My promises" })).toHaveCount(0);
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBeLessThan(80);
    for (const name of ["New promise", "Proof", "Try to break it", "Status", "Connect wallet"]) await expect(sidebar.getByRole(name === "New promise" || name === "Connect wallet" ? "button" : "link", { name })).toBeVisible();
    await expect(sidebar.getByRole("button", { name: /^Telegram alerts/ })).toBeVisible();
    await sidebar.getByRole("button", { name: "Expand sidebar" }).click();
    await expect(sidebar.getByRole("heading", { name: "My promises" })).toBeVisible();
    await expect.poll(async () => (await sidebar.boundingBox())?.width ?? 0).toBe(wide?.width ?? 260);
  });
});
