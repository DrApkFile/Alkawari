import { writeFileSync } from "node:fs";
import { encodeFunctionData, parseAbi } from "viem";
import { Capture } from "./capture.ts";
import { EVIDENCE, NFT, PAYER, recorderAccount, SENTENCES, SITE } from "./settings.ts";

process.loadEnvFile("contracts/.env");
const capture = new Capture();
await capture.open(true);
const page = capture.page;
const owner = recorderAccount().address;
const records: { kind: string; href: string; text: string; links: { text: string | null; href: string }[] }[] = [];

async function plan(sentence: string) {
  await page.goto(`${SITE}/app`, { waitUntil: "domcontentloaded" });
  await capture.click(page.getByRole("button", { name: "New promise", exact: true }));
  await capture.type(page.locator("#sentence"), sentence);
  await capture.click(page.getByRole("button", { name: "Plan it", exact: true }));
  await page.getByRole("heading", { name: "Checked plan: summary written by code" }).waitFor({ timeout: 100_000 });
  await capture.focus(page.locator('section[aria-labelledby="summary-title"]'), "alert-summary-never-moves-money");
  await page.waitForTimeout(3200);
}

async function sign() {
  const button = page.getByRole("button", { name: "Sign create rule", exact: true });
  await page.waitForFunction(() => !(Array.from(document.querySelectorAll("button")).find((item) => item.textContent === "Sign create rule")?.disabled ?? true));
  await capture.click(button);
  await page.getByText("✓ matches the chain", { exact: true }).waitFor({ timeout: 100_000 });
  await capture.focus(page.getByTestId("readback"), "alert-receipt-match");
  await page.waitForTimeout(1600);
  const link = page.getByRole("link", { name: "Follow it on chain" });
  const href = await link.getAttribute("href");
  if (href === null) throw new Error("Watch rule link is missing");
  await capture.click(link);
  await page.getByText("Watching", { exact: true }).waitFor({ timeout: 180_000 });
  await capture.focus(page.getByRole("region", { name: "On Base Sepolia", exact: true }), "watch-before-trigger");
  return href;
}

async function trigger(to: string, data: string) {
  return page.evaluate(async (tx) => {
    const provider = Reflect.get(window, "ethereum") as { request: (request: { method: string; params: readonly unknown[] }) => Promise<unknown> };
    await provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: "0x14a34" }] });
    return provider.request({ method: "eth_sendTransaction", params: [tx] });
  }, { from: owner, to, data });
}

async function observe(kind: string, href: string) {
  const alert = page.getByText(/^Alert: /).first();
  await alert.waitFor({ timeout: 180_000 });
  await capture.focus(alert, `${kind}-alert-on-chain`);
  await page.waitForTimeout(5000);
  const region = page.getByRole("region", { name: "On Base Sepolia", exact: true });
  records.push({ kind, href, text: await region.innerText(), links: await region.locator("a").evaluateAll((links) => links.map((link) => { if (!(link instanceof HTMLAnchorElement)) throw new Error("Expected a transaction anchor"); return { text: link.textContent, href: link.href }; })) });
  writeFileSync(`${EVIDENCE}/watch-observed.json`, `${JSON.stringify(records, null, 2)}\n`);
}

try {
  capture.mark(6, "NFT watch summary, signature, DEMO token 2 transfer and alert");
  await plan(SENTENCES.nft);
  const nftRule = await sign();
  await trigger(NFT, encodeFunctionData({ abi: parseAbi(["function transferFrom(address from,address to,uint256 tokenId)"]), functionName: "transferFrom", args: [owner, PAYER, 2n] }));
  await observe("nft", nftRule);
  capture.mark(7, "Approval watch summary, signature, real 3 USDC approval and alert");
  await plan(SENTENCES.approval);
  const approvalRule = await sign();
  await trigger("0x036CbD53842c5426634e7929541eC2318f3dCF7e", encodeFunctionData({ abi: parseAbi(["function approve(address spender,uint256 amount) returns (bool)"]), functionName: "approve", args: [PAYER, 3_000_000n] }));
  await observe("approval", approvalRule);
  capture.mark(8, "Daily schedule summary only; no signature");
  await page.goto(`${SITE}/app`, { waitUntil: "domcontentloaded" });
  await capture.click(page.getByRole("button", { name: "New promise", exact: true }));
  await capture.click(page.getByRole("button", { name: "Add contact", exact: true }));
  const dialog = page.getByRole("dialog", { name: "Add contact" });
  await capture.type(dialog.getByRole("textbox", { name: "Name", exact: true }), "savings");
  await capture.type(dialog.getByRole("textbox", { name: "Address", exact: true }), owner, 24);
  await capture.click(dialog.getByRole("button", { name: "Add", exact: true }));
  await capture.type(page.locator("#sentence"), SENTENCES.schedule);
  await capture.click(page.getByRole("button", { name: "Plan it", exact: true }));
  await page.getByRole("heading", { name: "Checked plan: summary written by code" }).waitFor({ timeout: 100_000 });
  await capture.focus(page.locator('section[aria-labelledby="summary-title"]'), "unsigned-schedule-summary");
  await page.waitForTimeout(5000);
  await capture.close();
} catch (error) {
  await capture.close(error);
  throw error;
}
