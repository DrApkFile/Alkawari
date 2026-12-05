import { chmodSync, existsSync } from "node:fs";
import { chromium, expect, type Page } from "@playwright/test";
import { encodeFunctionData, erc20Abi, parseEventLogs, type Address, type Hex } from "viem";
import { TriggerKind } from "@alkawari/core";
import { GOALS_ABI, encodeGoals } from "@alkawari/core/goals";
import { checkGoalResponse, goalsResponseSchema, goalsRequestSchema } from "../../../app/src/lib/goals/api.ts";
import { OUT, SITE, STORAGE, addresses, append, network, state, submitted, write } from "./context.ts";
import { install } from "./provider.ts";
import { contacts, plans, type Stage } from "./plans.ts";

async function connect(page: Page) {
  const connected = page.getByTestId("wallet-short");
  await connected.waitFor({ timeout: 5_000 }).catch(() => undefined);
  if (await connected.isVisible()) return;
  await page.getByRole("button", { name: "Connect wallet", exact: true }).first().click();
  const choice = page.getByRole("button", { name: "Goals live proof · testnet only", exact: true });
  await Promise.race([choice.waitFor(), connected.waitFor()]);
  if (!await connected.isVisible()) await choice.click({ timeout: 5_000 });
  await connected.waitFor();
}
function permit(map: Map<string, string>, chainId: number, to: Address, data: Hex, label: string) { map.set(`${chainId}:${to.toLowerCase()}:${data}`, label); }
export async function browser(action: string, stage: Stage) {
  const plan = plans[stage];
  const permissions = new Map<string, string>();
  const instance = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
  const storage = STORAGE;
  const context = await instance.newContext({ viewport: { width: 1920, height: 1080 }, ...(existsSync(storage) ? { storageState: storage } : {}) });
  await install(context, permissions);
  await context.addInitScript((book) => { localStorage.setItem("alkawari.addressBook.v1", JSON.stringify(book)); }, contacts);
  const page = await context.newPage();
  page.setDefaultTimeout(90_000);
  page.on("pageerror", (error) => { append("browser-errors", { at: new Date().toISOString(), action, stage, message: error.message }); });
  try {
    const current = state().plans[stage];
    await page.goto(current === undefined ? `${SITE}/goals` : `${SITE}/goals/${current.chainId}/${current.id}`, { waitUntil: "domcontentloaded" });
    await connect(page);
    console.log(JSON.stringify({ phase: "connected", action, stage }));
    if (action === "create") {
      if (current !== undefined || submitted().some((entry) => entry.label === `create-${stage}`)) throw new Error("Plan creation already exists; recover it without resubmitting");
      await page.getByRole("textbox", { name: "Your goals plan", exact: true }).fill(plan.sentence);
      await page.getByRole("combobox", { name: /^Pay on/ }).selectOption(plan.settings.network);
      await page.getByLabel("Stops after (days)", { exact: true }).fill("1");
      for (const [label, value] of [["Maximum USDC per trigger", plan.settings.perRun], ["This plan's daily cap (USDC)", plan.settings.perDay], ["Shared goals daily cap (USDC)", plan.settings.walletPerDay], ["Keep this balance (USDC)", plan.settings.protectedBalance]] as const) await page.getByLabel(label, { exact: true }).fill(value);
      const pending = page.waitForResponse(`${SITE}/api/goals/plan`);
      await page.getByRole("button", { name: "Check my goals plan", exact: true }).click();
      const response = await pending;
      const raw: unknown = await response.json();
      write(`api-${stage}-${Date.now().toString()}`, { request: response.request().postDataJSON() as unknown, httpStatus: response.status(), response: raw });
      const request = goalsRequestSchema.parse(response.request().postDataJSON());
      const body = goalsResponseSchema.parse(raw);
      if (body.status !== "checked") throw new Error(`Real planner returned ${body.code}; nothing was signed`);
      const review = checkGoalResponse(request, body);
      if (review === null || request.connectedAddress !== addresses.owner || request.sentence !== plan.sentence || Object.entries(plan.settings).some(([key, value]) => Reflect.get(request.settings, key) !== value)) throw new Error("Independent goals verification or owner/settings mismatch");
      const items = review.checked.plan.items;
      if (items.length !== plan.items.length || items.some((item, index) => { const expected = plan.items[index]; return expected === undefined || item.recipient !== expected.recipient || item.target !== expected.target || item.intervalSeconds !== expected.intervalSeconds; })) throw new Error("Model entries differ from the exact proof intentions");
      const target = network(plan.chainId).target;
      const create = encodeGoals(review.checked);
      if (create === null || review.checked.plan.terms.triggerChainId !== 84532n || review.checked.plan.terms.triggerKind !== TriggerKind.TOKEN_RECEIVED) throw new Error("Proof requires the reviewed Base payment trigger");
      write(`review-${stage}`, { request, response: body, independentlyVerified: true });
      permit(permissions, plan.chainId, create.to, create.data, `create-${stage}`);
      permit(permissions, plan.chainId, target.token, encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [target.executor, review.checked.plan.approval] }), `approve-${stage}`);
      const panel = page.getByTestId("goals-review");
      await panel.getByRole("checkbox").check();
      await page.screenshot({ path: `${OUT}/review-${stage}.png`, fullPage: true });
      const approve = panel.getByRole("button", { name: "Approve the reviewed goals allowance", exact: true });
      if (await approve.isEnabled()) await approve.click();
      const createButton = panel.getByRole("button", { name: "Create this goals plan", exact: true });
      await expect(createButton).toBeEnabled({ timeout: 90_000 });
      await createButton.click();
      const link = page.getByRole("link", { name: "Open its progress and chain receipt", exact: true });
      await link.waitFor({ timeout: 120_000 });
      const sent = submitted().find((entry) => entry.label === `create-${stage}`);
      if (sent === undefined) throw new Error("Missing public submitted creation intent");
      const receipt = await network(plan.chainId).client.getTransactionReceipt({ hash: sent.hash });
      const created = parseEventLogs({ abi: GOALS_ABI, eventName: "GoalPlanCreated", logs: receipt.logs, strict: true }).find((event) => event.address.toLowerCase() === target.executor.toLowerCase() && event.args.owner === addresses.owner && event.args.summaryHash === review.checked.summaryHash);
      if (receipt.status !== "success" || created === undefined) throw new Error("Missing matching real creation receipt");
      const next = state(); next.plans[stage] = { chainId: plan.chainId, id: created.args.planId.toString(), hash: sent.hash, summaryHash: review.checked.summaryHash }; write("state", next);
      await link.click();
      await page.getByText("✓ Matches the checked review:", { exact: false }).waitFor({ timeout: 120_000 });
    } else {
      if (current === undefined) throw new Error("No recorded plan to manage");
      const target = network(current.chainId).target;
      await page.getByRole("heading", { name: "Manage this goals plan", exact: true }).waitFor();
      if (action === "cancel") {
        permit(permissions, current.chainId, target.executor, encodeFunctionData({ abi: GOALS_ABI, functionName: "cancelPlan", args: [BigInt(current.id)] }), `cancel-${stage}`);
        await page.getByRole("button", { name: "Cancel this goals plan", exact: true }).click();
        await page.getByText("Status: Cancelled", { exact: false }).waitFor();
      } else if (action === "policy") {
        const panel = page.locator("section[aria-labelledby='goals-policy-title']");
        const policy = await network(current.chainId).client.readContract({ address: target.executor, abi: GOALS_ABI, functionName: "getWalletPolicy", args: [addresses.owner] });
        if (policy.spentInDay !== 30_000n || policy.version !== 1n) throw new Error("Expected charged spending and original policy version");
        permit(permissions, current.chainId, target.executor, encodeFunctionData({ abi: GOALS_ABI, functionName: "setWalletPolicy", args: [50_000n, 70_000n, false, policy.version] }), "policy-floor");
        await panel.getByLabel("Shared daily budget (USDC)", { exact: true }).fill("0.05");
        await panel.getByLabel("Protected balance (USDC)", { exact: true }).fill("0.07");
        await panel.getByRole("checkbox").last().check();
        await panel.getByRole("button", { name: "Update my shared goals policy", exact: true }).click();
        await panel.getByText("Current policy version 2:", { exact: false }).waitFor();
      } else if (action !== "show") throw new Error("Unsupported browser action");
    }
    await page.screenshot({ path: `${OUT}/${action}-${stage}-${Date.now().toString()}.png`, fullPage: true });
    write(`browser-${action}-${stage}`, { at: new Date().toISOString(), url: page.url(), body: await page.locator("body").innerText() });
    console.log(JSON.stringify({ completed: action, stage, url: page.url() }));
  } catch (error) {
    append("browser-attempt-errors", { at: new Date().toISOString(), action, stage, message: error instanceof Error ? error.message : "Unknown browser failure" });
    throw error;
  } finally {
    await page.screenshot({ path: `${OUT}/attempt-${action}-${stage}-${Date.now().toString()}.png`, fullPage: true }).catch(() => undefined);
    await context.storageState({ path: storage }); chmodSync(storage, 0o600); await instance.close();
  }
}
