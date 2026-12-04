import { expect, test } from "@playwright/test";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../src/lib/server/planRoute.ts";

const OLD = "send 10% of what I get paid to my savings";
const FIXED = "When I get USDC on Base, send 10% to my savings";
const CHAIN_NOW = 1_795_830_000n;
const PLAN = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: "book:savings" },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
};

test("AMBIGUOUS at 390 px: code lists the missing token and network, and one click plans a complete example", async ({ page }) => {
  const sentences: string[] = [];
  await page.route("https://sepolia.base.org/**", (route) => route.abort());
  await page.route("**/api/plan", async (route) => {
    const body = route.request().postDataJSON() as { sentence: string };
    sentences.push(body.sentence);
    const output = body.sentence === OLD ? { kind: "refusal", reason: "AMBIGUOUS", explanation: "Missing network for token_received trigger." } : PLAN;
    const reply = await handlePlan(body, { plan: () => Promise.resolve({ ok: true, record: { status: "recorded" }, output }), chainNow: () => Promise.resolve(CHAIN_NOW), registry: TESTNET_REGISTRY, firstChainId: 84532 });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });
  await page.goto("/app");
  await page.locator("#sentence").fill(OLD);
  await page.getByRole("button", { name: "Plan it" }).click();
  const help = page.getByTestId("ambiguous-help");
  await expect(help).toBeVisible();
  await expect(help.locator("[data-detail]")).toHaveText(["the token (USDC)", "the network (Base or Unichain)"]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
  await help.getByRole("button", { name: FIXED, exact: true }).click();
  await expect(page.getByTestId("user-sentence")).toHaveText([`You wrote: ${OLD}`, `You wrote: ${FIXED}`]);
  await expect(page.locator(".summary")).toContainText('to "savings" from your address book');
  expect(sentences).toEqual([OLD, FIXED]);
});
