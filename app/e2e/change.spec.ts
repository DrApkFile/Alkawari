import { expect, test, type Page } from "@playwright/test";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../src/lib/server/planRoute.ts";
import { answer, BOOK, CHAIN_NOW, CREATED_BLOCK, currentRule, emptyChain, fixedPlan, OWNER, RULE_ID, signedRecordScript } from "./chainMock.ts";

const FAKE_WALLET = `
  window.ethereum = {
    request: async ({ method }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return ["${OWNER}"];
      if (method === "eth_chainId") return "0x14a34";
      throw Object.assign(new Error("not available in this test"), { code: 4200 });
    },
    on: () => {},
    removeListener: () => {},
  };
  localStorage.setItem("alkawari.addressBook.v1", ${JSON.stringify(JSON.stringify(BOOK))});
`;

async function mockChains(page: Page, calls: string[]) {
  const mock = currentRule();
  await page.addInitScript(FAKE_WALLET);
  await page.route("https://sepolia.base.org/**", answer(mock, calls));
  await page.route("https://lasna-rpc.rnk.dev/**", emptyChain);
  await page.route("https://sepolia.unichain.org/**", emptyChain);
  return mock;
}

async function noOverflow(page: Page) {
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);
}

test("A04 receipt at 390 px: signed summary, its SHA-256, ✓ matches the chain, the creation tx and the runs", async ({ page }) => {
  const calls: string[] = [];
  const mock = await mockChains(page, calls);
  await page.addInitScript(signedRecordScript(mock.verified));
  await page.goto(`/rule/84532/${RULE_ID.toString()}/receipt?from=${CREATED_BLOCK.toString()}`);
  await expect(page.locator(".summary")).toHaveText(mock.verified.summary);
  await expect(page.getByText("SHA-256", { exact: true })).toBeVisible();
  await expect(page.locator("dd code").first()).toHaveText(/^0x[0-9a-f]{64}$/);
  await expect(page.getByText("✓ matches the chain")).toBeVisible();
  await expect(page.getByText("0 executed, 0 refused")).toBeVisible();
  expect(calls).toContain("eth_getTransactionReceipt");
  await noOverflow(page);
});

test("B10 change at 390 px: the read-back rule goes to the planner, the diff and the carry-over show, and every step is simulated before signing", async ({ page }) => {
  const calls: string[] = [];
  const plannerInputs: unknown[] = [];
  await mockChains(page, calls);
  await page.route("**/api/plan", async (route) => {
    const reply = await handlePlan(route.request().postDataJSON(), {
      plan: (input) => {
        plannerInputs.push(input);
        return Promise.resolve({ ok: true, record: { status: "recorded" }, output: fixedPlan("3") });
      },
      chainNow: () => Promise.resolve(CHAIN_NOW),
      registry: TESTNET_REGISTRY,
      firstChainId: 84532,
    });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });

  await page.goto(`/rule/84532/${RULE_ID.toString()}?from=${CREATED_BLOCK.toString()}`);
  await page.getByRole("button", { name: "Change this rule" }).click();
  await page.getByRole("region", { name: "Change this rule" }).getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog", { name: "Choose a wallet" }).getByRole("button", { name: "Browser wallet (window.ethereum)" }).click();
  await page.locator("#change-sentence").fill("make it 3 a day");
  await page.getByRole("button", { name: "Plan the change" }).click();

  await expect(page.getByText("new: 3 USDC")).toBeVisible();
  await expect(page.getByText("now: 2 USDC")).toBeVisible();
  await expect(page.getByText("2 USDC already went out today under the old rule. The new rule's count starts at 0, so up to 3 more could go today (5 in total).")).toBeVisible();
  expect(plannerInputs).toHaveLength(1);
  expect(plannerInputs[0]).toMatchObject({ sentence: "make it 3 a day", currentRule: { limits: { perDay: "2" }, action: { recipient: "book:savings" } } });

  await page.getByRole("button", { name: "Start tomorrow (UTC)" }).click();
  await expect(page.getByText("Triggers between the two transactions are not handled by either rule.")).toBeVisible();
  await expect(page.getByText("would succeed")).toHaveCount(3);
  expect(calls).toContain("eth_simulateV1");
  await expect(page.getByRole("button", { name: "Sign cancel now" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sign the new rule" })).toBeDisabled();
  await noOverflow(page);
});
