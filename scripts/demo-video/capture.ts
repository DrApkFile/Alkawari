import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { chromium, type Browser, type BrowserContext, type Locator, type Page } from "@playwright/test";
import { z } from "zod";
import { EVIDENCE, SITE } from "./settings.ts";
import { installProvider } from "./provider.ts";

export const STORAGE = "/tmp/alkawari-demo-storage.json";
const eventSchema = z.strictObject({ type: z.string(), epochMs: z.number(), x: z.number().nullable(), y: z.number().nullable(), key: z.string().nullable(), target: z.string() });
interface Shot { id: number; label: string; start: number; end?: number }

export class Capture {
  readonly shots: Shot[] = [];
  readonly session = new Date().toISOString().replaceAll(":", "-");
  startedAt = Date.now();
  browser!: Browser;
  context!: BrowserContext;
  page!: Page;

  async open(restore = false) {
    mkdirSync(`${EVIDENCE}/raw`, { recursive: true });
    this.browser = await chromium.launch({ args: ["--disable-dev-shm-usage"], headless: true });
    this.context = await this.browser.newContext({
      viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1,
      recordVideo: { dir: `${EVIDENCE}/raw`, size: { width: 1920, height: 1080 } },
      ...(restore ? { storageState: STORAGE } : {}),
    });
    await this.context.addInitScript("globalThis.__name = (target) => target;");
    await installProvider(this.context);
    await this.context.exposeBinding("alkawariRecordInput", (_source, raw: unknown) => {
      const event = eventSchema.parse(raw);
      appendFileSync(`${EVIDENCE}/inputs-${this.session}.jsonl`, `${JSON.stringify({ ...event, shot: this.shots.at(-1)?.id ?? null, sessionSeconds: (event.epochMs - this.startedAt) / 1000 })}\n`);
    });
    await this.context.addInitScript(() => {
      const root = window as unknown as { alkawariRecordInput: (value: unknown) => Promise<void> };
      let pointer = { x: 960, y: 540 };
      for (const type of ["click", "keydown", "pointermove", "input", "scroll"]) {
        window.addEventListener(type, (event) => {
          if (event instanceof MouseEvent) pointer = { x: event.clientX, y: event.clientY };
          const element = event.target instanceof Element ? event.target : null;
          void root.alkawariRecordInput({ type, epochMs: performance.timeOrigin + performance.now(), ...pointer,
            key: event instanceof KeyboardEvent ? event.key : event instanceof InputEvent ? event.data : null,
            target: element?.getAttribute("aria-label") ?? element?.id ?? element?.tagName ?? "window" });
        }, true);
      }
    });
    this.startedAt = Date.now();
    this.page = await this.context.newPage();
    this.page.setDefaultTimeout(45_000);
    this.page.on("pageerror", (error) => { appendFileSync(`${EVIDENCE}/browser-errors.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), message: error.message })}\n`); });
    this.page.on("response", (response) => {
      if (response.url() !== `${SITE}/api/plan` && response.url() !== `${SITE}/api/break`) return;
      void response.json().then((body: unknown) => {
        appendFileSync(`${EVIDENCE}/recorded-api.jsonl`, `${JSON.stringify({ at: new Date().toISOString(), shot: this.shots.at(-1)?.id, url: response.url(), httpStatus: response.status(), request: response.request().postDataJSON() as unknown, response: body })}\n`);
      });
    });
  }

  mark(id: number, label: string) {
    const now = (Date.now() - this.startedAt) / 1000;
    const last = this.shots.at(-1);
    if (last !== undefined) last.end = now;
    this.shots.push({ id, label, start: now });
    console.log(JSON.stringify({ shot: id, label }));
  }

  async click(locator: Locator) {
    await locator.scrollIntoViewIfNeeded();
    const rect = await locator.boundingBox();
    if (rect === null) throw new Error("Click target has no bounding box");
    await this.page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2, { steps: 18 });
    await this.page.waitForTimeout(160);
    await locator.click();
  }

  async type(locator: Locator, text: string, delay = 62) {
    await this.click(locator);
    await locator.pressSequentially(text, { delay });
  }

  async focus(locator: Locator, name: string) {
    await locator.scrollIntoViewIfNeeded();
    await this.page.waitForTimeout(600);
    const rect = await locator.boundingBox();
    appendFileSync(`${EVIDENCE}/focus-${this.session}.jsonl`, `${JSON.stringify({ shot: this.shots.at(-1)?.id, name, seconds: (Date.now() - this.startedAt) / 1000, rect })}\n`);
  }

  async close(error: unknown = null) {
    const end = (Date.now() - this.startedAt) / 1000;
    const last = this.shots.at(-1);
    if (last !== undefined) last.end = end;
    const video = this.page.video();
    if (error !== null) console.error(error);
    if (this.browser.isConnected()) {
      await this.context.storageState({ path: STORAGE }).catch((caught: unknown) => { console.error("Could not save browser state", caught); });
      if (!this.page.isClosed()) await this.page.screenshot({ path: `${EVIDENCE}/frame-${this.session}.png` }).catch((caught: unknown) => { console.error("Could not save final browser frame", caught); });
      await this.context.close();
    }
    const path = await video?.path();
    await this.browser.close().catch(() => undefined);
    writeFileSync(`${EVIDENCE}/shots-${this.session}.json`, `${JSON.stringify({ session: this.session, startedAtEpochMs: this.startedAt, raw: path, viewport: { width: 1920, height: 1080 }, error: error instanceof Error ? error.message : error, shots: this.shots }, null, 2)}\n`);
    console.log(JSON.stringify({ raw: path, shots: this.shots, error: error instanceof Error ? error.message : error }));
  }
}
