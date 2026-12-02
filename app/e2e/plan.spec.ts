import { expect, test, type Route } from "@playwright/test";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../src/lib/server/planRoute.ts";

const OWNER = "0x2B40C3271B664f096D888569577dA82bFF6Cf234";
const SAVINGS = "0x5aAeb6053F3E94C9b9A09f33669435E7Ef1BeAed";
const CHAIN_NOW = 1_795_830_000n;
const SENTENCE = "When I get paid in USDC on Base Sepolia, send 10% of it to savings.";
const MODEL_OUTPUT = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: "book:savings" },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
};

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
`;

interface RpcCall {
  readonly id: number;
  readonly method: string;
}

async function answerRpc(route: Route, calls: string[]) {
  const body: unknown = route.request().postDataJSON();
  const requests = (Array.isArray(body) ? body : [body]) as RpcCall[];
  const replies = requests.map((request) => {
    calls.push(request.method);
    if (request.method === "eth_getBlockByNumber") {
      return { jsonrpc: "2.0", id: request.id, result: { number: "0x3d8d1a0", timestamp: `0x${CHAIN_NOW.toString(16)}`, hash: `0x${"22".repeat(32)}`, transactions: [] } };
    }
    if (request.method === "eth_call") return { jsonrpc: "2.0", id: request.id, result: "0x" };
    return { jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "not mocked" } };
  });
  await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
}

test("plan to summary: a sentence becomes the code-rendered summary, and pre-flight runs before any signature", async ({ page }) => {
  const plannerInputs: unknown[] = [];
  const rpcCalls: string[] = [];
  await page.addInitScript(FAKE_WALLET);
  await page.route("https://sepolia.base.org/**", (route) => answerRpc(route, rpcCalls));
  await page.route("**/api/plan", async (route) => {
    const reply = await handlePlan(route.request().postDataJSON(), {
      plan: (input) => {
        plannerInputs.push(input);
        return Promise.resolve({ ok: true, record: { status: "recorded" }, output: MODEL_OUTPUT });
      },
      chainNow: () => Promise.resolve(CHAIN_NOW),
      registry: TESTNET_REGISTRY,
      firstChainId: 84532,
    });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });

  await page.goto("/");
  await expect(page.getByText("Alkawari is Hausa for")).toBeVisible();
  await page.getByRole("button", { name: "Connect wallet" }).click();
  await expect(page.getByText(OWNER)).toBeVisible();

  await page.getByPlaceholder("savings").fill("savings");
  await page.getByPlaceholder("0x…").fill(SAVINGS.toLowerCase());
  await page.getByRole("button", { name: "Add" }).click();
  await expect(page.locator(".ledger").getByText(SAVINGS)).toBeVisible();

  await page.locator("#sentence").fill(SENTENCE);
  await page.getByRole("button", { name: "Plan it" }).click();

  const summary = page.locator(".summary");
  await expect(summary).toContainText(`send 10% of that payment, rounded down, in USDC on Base Sepolia to "savings" from your address book (${SAVINGS})`);
  await expect(summary).toContainText("approve the Alkawari executor on Base Sepolia to take up to 6,000 USDC");
  await expect(page.getByText("What the AI said")).toBeVisible();
  await expect(page.locator(".ai-said pre")).toBeHidden();
  expect(plannerInputs).toEqual([{ sentence: SENTENCE, addressBook: [{ label: "savings", address: SAVINGS }] }]);

  await expect(page.getByText("would succeed")).toHaveCount(2);
  expect(rpcCalls.filter((method) => method === "eth_call")).toHaveLength(2);
  await expect(page.getByRole("button", { name: "Sign approve" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sign create rule" })).toBeDisabled();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
