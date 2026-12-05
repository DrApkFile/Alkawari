import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Locator } from "@playwright/test";
import { z } from "zod";
import { checkGoalResponse, goalsRequestSchema, goalsResponseSchema } from "../../app/src/lib/goals/api.ts";
import { addresses, SITE } from "../goals/live/context.ts";
import { contacts, plans } from "../goals/live/plans.ts";
import { install } from "../goals/live/provider.ts";

const folder = `evidence/demo-update/${new Date().toISOString().replaceAll(":", "-")}`;
mkdirSync(`${folder}/raw`, { recursive: true });
const eventSchema = z.strictObject({ type: z.string(), epochMs: z.number(), x: z.number(), y: z.number(), key: z.string().nullable() });
const browser = await chromium.launch({ args: ["--disable-dev-shm-usage"] });
const context = await browser.newContext({ viewport: { width: 1920, height: 1080 }, recordVideo: { dir: `${folder}/raw`, size: { width: 1920, height: 1080 } } });
await install(context, new Map());
await context.addInitScript((book) => { localStorage.setItem("alkawari.addressBook.v1", JSON.stringify(book)); }, contacts);
let epoch = Date.now();
await context.exposeBinding("recordUpdateInput", (_source, raw: unknown) => {
  const event = eventSchema.parse(raw);
  appendFileSync(`${folder}/inputs.jsonl`, `${JSON.stringify({ ...event, seconds: (event.epochMs - epoch) / 1000 })}\n`);
});
await context.addInitScript(() => {
  let x = 960, y = 540;
  for (const type of ["pointermove", "click", "keydown", "scroll"]) window.addEventListener(type, (event) => {
    if (event instanceof MouseEvent) { x = event.clientX; y = event.clientY; }
    const send = Reflect.get(window, "recordUpdateInput") as (value: unknown) => Promise<void>;
    void send({ type, epochMs: performance.timeOrigin + performance.now(), x, y, key: event instanceof KeyboardEvent ? event.key : null });
  }, true);
});
const page = await context.newPage();
epoch = Date.now();
page.setDefaultTimeout(90_000);
const shots: { name: string; start: number; end: number; focus: { x: number; y: number; width: number; height: number } | null; body: string }[] = [];
const now = () => (Date.now() - epoch) / 1000;
const write = (name: string, value: unknown) => { writeFileSync(`${folder}/${name}.json`, `${JSON.stringify(value, null, 2)}\n`); };
page.on("pageerror", (error) => { appendFileSync(`${folder}/errors.jsonl`, `${JSON.stringify({ at: now(), message: error.message })}\n`); });
async function click(target: Locator) {
  await target.scrollIntoViewIfNeeded();
  const rect = await target.boundingBox();
  if (rect === null) throw new Error("Missing real click target");
  await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 16 });
  await target.click();
}
async function shot(name: string, target: Locator, seconds: number) {
  await target.scrollIntoViewIfNeeded();
  await page.waitForTimeout(700);
  const start = now();
  const focus = await target.boundingBox();
  await page.waitForTimeout(seconds * 1000);
  shots.push({ name, start, end: now(), focus, body: await page.locator("body").innerText() });
  await page.screenshot({ path: `${folder}/${name}.png` });
  console.log(JSON.stringify({ captured: name, start, end: now() }));
}
let error: string | null = null;
try {
  await page.goto(`${SITE}/goals`, { waitUntil: "domcontentloaded" });
  await click(page.getByRole("button", { name: "Connect wallet", exact: true }).first());
  await click(page.getByRole("button", { name: "Goals live proof · testnet only", exact: true }));
  await page.getByTestId("wallet-short").waitFor();
  const input = page.getByRole("textbox", { name: "Your goals plan", exact: true });
  const typingStart = now();
  await click(input);
  await input.pressSequentially(plans.priority.sentence, { delay: 48 });
  await page.getByRole("combobox", { name: /^Pay on/ }).selectOption("unichain");
  for (const [label, value] of [["Stops after (days)", "1"], ["Maximum USDC per trigger", "0.02"], ["This plan's daily cap (USDC)", "0.04"], ["Shared goals daily cap (USDC)", "0.05"], ["Keep this balance (USDC)", "0.07"]] as const) {
    await page.getByLabel(label, { exact: true }).fill(value);
  }
  const pending = page.waitForResponse(`${SITE}/api/goals/plan`);
  await click(page.getByRole("button", { name: "Check my goals plan", exact: true }));
  const response = await pending;
  const raw: unknown = await response.json();
  write("planner", { httpStatus: response.status(), request: response.request().postDataJSON() as unknown, response: raw });
  const request = goalsRequestSchema.parse(response.request().postDataJSON());
  const body = goalsResponseSchema.parse(raw);
  if (body.status !== "checked" || checkGoalResponse(request, body) === null || request.connectedAddress !== addresses.owner) throw new Error("Live goals review did not verify; no transaction was permitted");
  write("typing", { start: typingStart, resultAppeared: now() });
  await shot("summary", page.getByTestId("goals-review"), 7);
  await page.goto(`${SITE}/goals/1301/1`, { waitUntil: "domcontentloaded" });
  await page.getByText("0.015 USDC of 0.015 USDC lifetime target", { exact: true }).waitFor();
  await shot("progress", page.getByRole("heading", { name: "Bills first, then your goals", exact: true }).locator(".."), 9);
  await page.goto(`${SITE}/proof#income-to-goals-controlled-live-proof`, { waitUntil: "domcontentloaded" });
  const proof = page.locator("section[aria-labelledby='income-to-goals-controlled-live-proof']");
  await shot("proof", proof, 5);
  await shot("cap", proof.locator("tbody tr").nth(5), 5);
  await shot("floor", proof.locator("tbody tr").last(), 5);
} catch (caught) {
  error = caught instanceof Error ? caught.message : String(caught);
  console.error(error);
} finally {
  await page.screenshot({ path: `${folder}/last-frame.png` }).catch(() => undefined);
  const video = page.video();
  await context.close();
  const raw = await video?.path();
  await browser.close();
  write("capture", { classification: "real live-site footage; unsigned new review and read-only historical C30 proof; no new transactions", epoch, raw, shots, error });
  console.log(JSON.stringify({ folder, raw, error }));
}
if (error !== null) process.exitCode = 1;
