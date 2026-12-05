import { expect, test } from "@playwright/test";
import { build } from "esbuild";
import { readdirSync } from "node:fs";
import { resolve } from "node:path";
import { handleGoalsPlan } from "../src/lib/server/goalsRoute.ts";
import { GOAL_TEST_MODEL, GOAL_TEST_SETTINGS, GOAL_TEST_TEXT, GOAL_TEST_NOW, goalContext } from "../../packages/core/test/goals/fixture.ts";
import { installCompletenessWallet } from "./completenessWallet.ts";
import { mockGoalsWalletRpc } from "./goalsMock.ts";
import { goalsDeployment } from "../src/lib/goals/deployments.ts";

test("G12 goals navigation stays reachable without overflow across tablet and desktop widths", async ({ page }) => {
  for (const width of [768, 1024, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/goals");
    if (width < 1024) await page.getByRole("button", { name: "Menu", exact: true }).click();
    await expect(page.getByRole("link", { name: "Goals and bills", exact: true }).filter({ visible: true })).toBeVisible();
    const layout = await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - innerWidth, elements: [...document.querySelectorAll("body *")].map((node) => ({ tag: node.tagName, text: node.textContent.slice(0, 60), right: node.getBoundingClientRect().right })).filter((item) => item.right > innerWidth + 1).slice(0, 12) }));
    expect(layout.overflow, JSON.stringify({ width, ...layout })).toBeLessThanOrEqual(0);
  }
});

test("G12 the real goals editor verifies the configured deployment and withholds signing until its owner connects at mobile width", async ({ page }) => {
  const target = goalsDeployment(84532);
  const context = { now: GOAL_TEST_NOW.toString(), deployment: target === null ? null : { executor: target.executor, engine: target.engine }, policy: target === null ? null : { perDay: "0", protectedBalance: "0", version: "0", paused: false } };
  await mockGoalsWalletRpc(page);
  await page.addInitScript((book) => { localStorage.setItem("alkawari.addressBook.v1", JSON.stringify(book)); }, goalContext().addressBook);
  await page.route("**/api/goals/plan", async (route) => {
    const response = await handleGoalsPlan(route.request().postDataJSON(), { plan: () => Promise.resolve({ ok: true, output: GOAL_TEST_MODEL, record: { status: "recorded" } }), context: () => Promise.resolve(context) });
    await route.fulfill({ status: response.httpStatus, contentType: "application/json", body: JSON.stringify(response.body) });
  });
  await page.goto("/goals");
  await page.getByRole("textbox", { name: "Your goals plan", exact: true }).fill(GOAL_TEST_TEXT);
  for (const [label, value] of [["Maximum USDC per trigger", GOAL_TEST_SETTINGS.perRun], ["This plan's daily cap (USDC)", GOAL_TEST_SETTINGS.perDay], ["Shared goals daily cap (USDC)", GOAL_TEST_SETTINGS.walletPerDay], ["Keep this balance (USDC)", GOAL_TEST_SETTINGS.protectedBalance]] as const) await page.getByLabel(label, { exact: true }).fill(value);
  await page.getByRole("button", { name: "Check my goals plan" }).click();
  const review = page.getByTestId("goals-review");
  await expect(review).toContainText("summary written by code");
  await expect(review).toContainText("rent");
  await expect(review).toContainText("Keep at least 50 USDC");
  if (target === null) await expect(review).toContainText("transaction signing is unavailable");
  else {
    await expect(review).toContainText(target.executor);
    await expect(review).toContainText("Connect the wallet named in this review");
    await expect(review.getByRole("button", { name: "Connect wallet", exact: true })).toHaveCount(2);
  }
  await expect(page.getByRole("button", { name: "Create this goals plan" })).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByLabel("Maximum USDC per trigger").fill("2");
  await expect(review).toHaveCount(0);
});

test("G12 actual goals wallet components approve exact reviewed terms and recover an UNKNOWN creation without resubmitting", async ({ page }, testInfo) => {
  const bundle = await build({ entryPoints: [resolve("e2e/tools/goalsHarness.tsx")], bundle: true, write: false, format: "iife", platform: "browser", jsx: "automatic", minify: true, define: { "process.env.NODE_ENV": '"production"' } });
  const code = bundle.outputFiles[0]?.text;
  if (code === undefined) throw new Error("No controlled component bundle");
  const css = readdirSync(resolve(".next/static/chunks")).filter((name) => name.endsWith(".css")).map((name) => `<link rel="stylesheet" href="/_next/static/chunks/${name}">`).join("");
  await page.route("**/controlled-goals", (route) => route.fulfill({ contentType: "text/html", body: `<html><head><meta name="viewport" content="width=device-width,initial-scale=1">${css}</head><body><div id="root"></div><script>${code.replaceAll("</script", "<\\/script")}</script></body></html>` }));
  await installCompletenessWallet(page);
  const rpc = await mockGoalsWalletRpc(page);
  await page.goto("/controlled-goals");
  await page.getByRole("button", { name: "Connect controlled wallet" }).click();
  await page.getByRole("button", { name: "Completeness test wallet", exact: true }).click();
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Approve the reviewed goals allowance", exact: true }).click();
  await expect(page.getByRole("button", { name: "Create this goals plan", exact: true })).toBeEnabled();
  await page.getByRole("button", { name: "Create this goals plan", exact: true }).click();
  await expect.poll(() => page.evaluate(() => localStorage.getItem("e2e.submitted"))).toBe("2");
  await page.reload();
  await expect(page.getByRole("button", { name: "Create this goals plan", exact: true })).toBeDisabled();
  const recheck = page.getByRole("button", { name: "Read this transaction again" });
  await expect(recheck).toBeEnabled({ timeout: 10_000 });
  rpc.confirmCreate();
  await expect(page.getByRole("link", { name: "Open its progress and chain receipt" })).toHaveAttribute("href", "/goals/84532/9", { timeout: 10_000 });
  expect(await page.evaluate(() => localStorage.getItem("e2e.submitted"))).toBe("2");
  const calls = rpc.calls.filter((call) => call.method === "eth_call");
  expect(calls.some((call) => JSON.stringify(call.params).includes("0x095ea7b3"))).toBe(true);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole("main").screenshot({ path: testInfo.outputPath("controlled-goals-390.png") });
});
