import type { Page } from "@playwright/test";
import type { PageResult } from "./pages.ts";

const SETTLE_MS = 3_000;
const TITLE = "Promises the Chain Keeps";

export async function auditLanding(page: Page, result: PageResult): Promise<void> {
  const heading = page.getByRole("heading", { level: 1, name: TITLE });
  if (!(await heading.isVisible())) result.failures.push(`the heading "${TITLE}" is not visible`);
  await page.waitForTimeout(SETTLE_MS);
  result.facts["headingOpacity"] = await page.evaluate("getComputedStyle(document.querySelector('h1')).opacity").catch(() => null);
  if (result.facts["headingOpacity"] !== "1") result.failures.push(`the heading is not fully shown (opacity ${String(result.facts["headingOpacity"])})`);
  const promise = await page.getByRole("link", { name: "Make a promise" }).getAttribute("href").catch(() => null);
  result.facts["makeAPromiseHref"] = promise;
  if (promise !== "/app") result.failures.push(`"Make a promise" links to ${promise ?? "nothing"}, not /app`);
  const latency = await page.getByTestId("latency").innerText().catch(() => "");
  result.facts["latencyCard"] = latency;
  if (!/\d/.test(latency)) result.failures.push("the latency card shows no measured value");
  result.facts["videoReadyState"] = await page.evaluate("document.querySelector('video').readyState").catch(() => null);
  const overflow = Number(await page.evaluate("document.documentElement.scrollWidth - window.innerWidth"));
  result.facts["horizontalOverflowPx"] = overflow;
  if (overflow > 0) result.failures.push(`the page scrolls sideways by ${overflow.toString()} px`);
}
