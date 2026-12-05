import { expect, test, type Route } from "@playwright/test";
import { encodeAbiParameters, toFunctionSelector } from "viem";
import { z } from "zod";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../src/lib/server/planRoute.ts";
import { verifiedResponseSchema } from "../src/lib/planApi.ts";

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

const rpcSchema = z.strictObject({ id: z.number(), jsonrpc: z.literal("2.0"), method: z.string(), params: z.array(z.unknown()).optional() });
const callSchema = z.strictObject({ from: z.string().optional(), to: z.string(), data: z.string(), value: z.string().optional() });
type RpcCall = z.infer<typeof rpcSchema>;
const COUNT_SELECTOR = toFunctionSelector("ruleCount()");

async function answerRpc(route: Route, calls: RpcCall[]) {
  const body: unknown = route.request().postDataJSON();
  const requests = (Array.isArray(body) ? body : [body]).map((value) => rpcSchema.parse(value));
  const replies = requests.map((request) => {
    calls.push(request);
    if (request.method === "eth_getBlockByNumber") {
      return { jsonrpc: "2.0", id: request.id, result: { number: "0x3d8d1a0", timestamp: `0x${CHAIN_NOW.toString(16)}`, hash: `0x${"22".repeat(32)}`, transactions: [] } };
    }
    if (request.method === "eth_call") {
      const tx = callSchema.parse(request.params?.[0]);
      return { jsonrpc: "2.0", id: request.id, result: tx.data === COUNT_SELECTOR ? encodeAbiParameters([{ type: "uint256" }], [0n]) : "0x" };
    }
    return { jsonrpc: "2.0", id: request.id, error: { code: -32601, message: "not mocked" } };
  });
  await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
}

test("plan to summary: a sentence becomes the code-rendered summary, and pre-flight runs before any signature", async ({ page }) => {
  const plannerInputs: unknown[] = [];
  const rpcCalls: RpcCall[] = [];
  let expectedCalls: readonly { readonly to: string; readonly data: string }[] = [];
  await page.addInitScript(FAKE_WALLET);
  await page.route(/https:\/\/sepolia\.(base|unichain)\.org\//, (route) => answerRpc(route, rpcCalls));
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
    const verified = verifiedResponseSchema.parse(reply.body);
    if (verified.approve === null) throw new Error("This fixture requires an approval simulation");
    expectedCalls = [verified.approve, verified.createRule];
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });

  await page.goto("/app");
  await expect(page.getByRole("heading", { name: "What should your money promise?" })).toBeVisible();
  await page.getByRole("button", { name: "Open menu" }).click();
  const sidebar = page.getByRole("complementary", { name: "Workspace" });
  await sidebar.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog", { name: "Choose a wallet" }).getByRole("button", { name: "Browser wallet (window.ethereum)" }).click();
  await expect(sidebar.getByRole("button", { name: `Wallet ${OWNER}, Base Sepolia` })).toBeVisible();
  await expect(sidebar.getByTestId("wallet-short")).toHaveText("0x2B40…f234");

  await expect(page.getByLabel("Use demo contacts")).toBeChecked();
  await page.getByLabel("Use demo contacts").uncheck();
  await sidebar.getByRole("button", { name: "Add contact" }).click();
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await dialog.getByPlaceholder("savings").fill("savings");
  await dialog.getByPlaceholder("0x…").fill(SAVINGS.toLowerCase());
  await dialog.getByRole("button", { name: "Add" }).click();
  await expect(dialog).toHaveCount(0);
  await expect(page.getByTestId("contacts")).toContainText("savings");
  await expect(page.getByTestId("contacts")).toContainText(SAVINGS);
  await sidebar.getByRole("button", { name: "Close menu" }).click();

  await page.locator("#sentence").fill(SENTENCE);
  await page.locator("#sentence").press("Enter");
  await expect(page.getByTestId("user-sentence")).toContainText(SENTENCE);
  await expect(page.locator("#sentence")).toHaveValue("");

  await expect(page.getByRole("heading", { name: "Checked plan: summary written by code" })).toBeVisible();
  await expect(page.getByTestId("approval-budget")).toContainText("6,000 USDC");
  const summary = page.locator(".summary");
  await expect(summary).toContainText(`send 10% of that payment, rounded down, in USDC on Base Sepolia to "savings" from your address book (${SAVINGS})`);
  await expect(summary).toContainText("approve the Alkawari executor on Base Sepolia to take up to 6,000 USDC");
  await expect(page.getByText("What the AI said")).toBeVisible();
  await expect(page.locator(".ai-said pre")).toBeHidden();
  expect(plannerInputs).toEqual([{ sentence: SENTENCE, addressBook: [{ label: "savings", address: SAVINGS }] }]);

  await expect(page.getByText("would succeed")).toHaveCount(2);
  const simulations = rpcCalls.filter((call) => call.method === "eth_call").map((call) => ({ ...callSchema.parse(call.params?.[0]), block: call.params?.[1] })).filter((call) => expectedCalls.some((expected) => expected.data === call.data));
  expect(simulations).toHaveLength(2);
  for (const expected of expectedCalls) expect(simulations).toContainEqual({ from: OWNER, to: expected.to, data: expected.data, block: "0x3d8d1a0" });
  await expect(page.getByRole("button", { name: "Sign approve" })).toBeEnabled();
  await expect(page.getByRole("button", { name: "Sign create rule" })).toBeDisabled();

  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("no wallet: demo contacts and the DEMO preview wallet give a real summary and a simulated pre-flight, and signing asks for a wallet", async ({ page }) => {
  const rpcCalls: RpcCall[] = [];
  const plannerBooks: unknown[] = [];
  const PREVIEW = "0x3b65c4f93447dFeE916DdAA5273C3757df7B5084";
  await page.route("https://sepolia.base.org/**", (route) => answerRpc(route, rpcCalls));
  await page.route("**/api/plan", async (route) => {
    const body = route.request().postDataJSON() as { connectedAddress: string };
    expect(body.connectedAddress).toBe(PREVIEW);
    const reply = await handlePlan(body, {
      plan: (input) => {
        plannerBooks.push(input.addressBook);
        return Promise.resolve({ ok: true, record: { status: "recorded" }, output: MODEL_OUTPUT });
      },
      chainNow: () => Promise.resolve(CHAIN_NOW),
      registry: TESTNET_REGISTRY,
      firstChainId: 84532,
    });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });

  await page.goto("/app");
  await page.getByRole("button", { name: "Open menu" }).click();
  await expect(page.getByLabel("Use demo contacts")).toBeChecked();
  await expect(page.getByTestId("demo-contacts")).toContainText(SAVINGS);
  await page.getByRole("button", { name: "Close menu" }).click();
  await page.getByTestId("examples").getByRole("button", { name: "When I get USDC on Base, send 10% to my savings", exact: true }).click();
  await expect(page.locator("#sentence")).toHaveValue("When I get USDC on Base, send 10% to my savings");
  await page.getByRole("button", { name: "Plan it" }).click();

  await expect(page.locator(".summary")).toContainText(`to "savings" from your address book (${SAVINGS})`);
  await expect(page.getByTestId("preview-wallet")).toContainText(PREVIEW);
  await expect(page.getByText("would succeed")).toHaveCount(2);
  await expect(page.getByRole("region", { name: "Sign" }).getByText("Connect a wallet to sign.")).toBeVisible();
  await expect(page.getByRole("button", { name: "Sign approve" })).toBeDisabled();
  expect(plannerBooks).toEqual([[{ label: "savings", address: SAVINGS }, { label: "mum", address: "0xfB6916095ca1df60bB79Ce92cE3Ea74c37c5d359" }]]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});
