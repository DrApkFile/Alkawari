import { fileURLToPath } from "node:url";
import { chromium, type Page, type Route } from "@playwright/test";
import { TESTNET_REGISTRY } from "@alkawari/core";
import { handlePlan } from "../../src/lib/server/planRoute.ts";

const OUT = fileURLToPath(new URL("../../../docs/design/workspace/", import.meta.url));
const CHAIN_NOW = 1_795_830_000n;
const SWAP = "Swap my ETH for USDC every Friday";
const EXAMPLE = "When I get USDC on Base, send 10% to my savings";
const PLAN = {
  kind: "plan",
  trigger: { type: "token_received", network: "base", token: "USDC", minAmount: null },
  action: { type: "send_percent", network: "base", token: "USDC", percentBps: 1000, recipient: "book:savings" },
  limits: { perRun: null, perDay: null, expiresInDays: null, maxRuns: null },
};

interface RpcCall {
  readonly id: number;
  readonly method: string;
}

async function rpc(route: Route) {
  const body: unknown = route.request().postDataJSON();
  const calls = (Array.isArray(body) ? body : [body]) as RpcCall[];
  const replies = calls.map((call) => {
    if (call.method === "eth_getBlockByNumber") return { jsonrpc: "2.0", id: call.id, result: { number: "0x3d8d1a0", timestamp: `0x${CHAIN_NOW.toString(16)}`, hash: `0x${"22".repeat(32)}`, transactions: [] } };
    if (call.method === "eth_call") return { jsonrpc: "2.0", id: call.id, result: "0x" };
    return { jsonrpc: "2.0", id: call.id, error: { code: -32601, message: "not mocked" } };
  });
  await route.fulfill({ contentType: "application/json", body: JSON.stringify(Array.isArray(body) ? replies : replies[0]) });
}

async function mock(page: Page) {
  await page.route("https://sepolia.base.org/**", rpc);
  await page.route("**/api/plan", async (route) => {
    const body = route.request().postDataJSON() as { sentence: string };
    const output = body.sentence === SWAP ? { kind: "refusal", reason: "NEEDS_SWAP", explanation: "The user wants a swap." } : PLAN;
    const reply = await handlePlan(body, { plan: () => Promise.resolve({ ok: true, record: { status: "recorded" }, output }), chainNow: () => Promise.resolve(CHAIN_NOW), registry: TESTNET_REGISTRY, firstChainId: 84532 });
    await route.fulfill({ status: reply.httpStatus, contentType: "application/json", body: JSON.stringify(reply.body) });
  });
}

const FAKE_WALLET = `
  window.ethereum = {
    request: async ({ method }) => {
      if (method === "eth_requestAccounts" || method === "eth_accounts") return ["0x2B40C3271B664f096D888569577dA82bFF6Cf234"];
      if (method === "eth_chainId") return "0x14a34";
      throw Object.assign(new Error("not available in screenshots"), { code: 4200 });
    },
    on: () => {},
    removeListener: () => {},
  };
`;

async function shoot(base: string, width: number, height: number, name: string, act: (page: Page) => Promise<void>, wallet = false) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: "reduce" });
  if (wallet) await page.addInitScript(FAKE_WALLET);
  await mock(page);
  await page.goto(`${base}/app`);
  await act(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${OUT}${name}.png` });
  await browser.close();
}

async function plan(page: Page, sentence: string) {
  await page.locator("#sentence").fill(sentence);
  await page.locator("#sentence").press("Enter");
}

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) throw new Error("usage: npx tsx app/e2e/tools/workspace-shots.ts <base URL>");
await shoot(base, 1440, 900, "empty-1440", async (page) => { await page.getByRole("heading", { name: "What should your money promise?" }).waitFor(); });
await shoot(base, 1440, 1400, "thread-1440", async (page) => {
  await plan(page, EXAMPLE);
  await page.getByText("would succeed").first().waitFor();
});
await shoot(base, 1440, 900, "refusal-1440", async (page) => {
  await plan(page, SWAP);
  await page.locator(".refusal").waitFor();
});
await shoot(base, 390, 844, "drawer-390", async (page) => {
  await page.getByRole("button", { name: "Open menu" }).click();
  await page.getByRole("complementary", { name: "Workspace" }).waitFor();
});
await shoot(base, 390, 844, "empty-390", async (page) => { await page.getByRole("heading", { name: "What should your money promise?" }).waitFor(); });
await shoot(base, 1440, 900, "sidebar-collapsed-1440", async (page) => {
  await page.getByRole("button", { name: "Collapse sidebar" }).click();
  await page.locator("aside[data-collapsed=true]").waitFor();
});
await shoot(base, 1440, 900, "sidebar-wallet-1440", async (page) => {
  await page.getByRole("region", { name: "Wallet" }).getByRole("button", { name: "Connect wallet" }).click();
  await page.getByRole("dialog", { name: "Choose a wallet" }).getByRole("button", { name: "Browser wallet (window.ethereum)" }).click();
  await page.getByRole("button", { name: /^Wallet 0x/ }).click();
  await page.getByRole("menuitem", { name: "Disconnect" }).waitFor();
}, true);
await shoot(base, 390, 844, "thread-390", async (page) => {
  await plan(page, EXAMPLE);
  await page.getByText("would succeed").first().waitFor();
});
process.stdout.write(`wrote screenshots to ${OUT}\n`);
