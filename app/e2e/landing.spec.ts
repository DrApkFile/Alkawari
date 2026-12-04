import { expect, test } from "@playwright/test";
import raw from "../../evidence/latency.json" with { type: "json" };
import { sameChainMedian } from "../src/lib/latency.ts";

test("landing at 390 px: no horizontal overflow, the h1 is shown, and 'Make a promise' links to /app", async ({ page }) => {
  await page.route("https://d8j0ntlcm91z4.cloudfront.net/**", (route) => route.abort());
  await page.route("https://db.onlinewebfonts.com/**", (route) => route.abort());
  await page.goto("/");
  const heading = page.getByRole("heading", { level: 1, name: "Promises the Chain Keeps" });
  await expect(heading).toBeVisible();
  await expect.poll(() => heading.evaluate((node) => getComputedStyle(node).opacity)).toBe("1");
  await expect(page.getByRole("link", { name: "Make a promise" })).toHaveAttribute("href", "/app");
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
});

test("landing card shows the median same-chain latency from evidence/latency.json, never an invented number", async ({ page }) => {
  await page.route("https://d8j0ntlcm91z4.cloudfront.net/**", (route) => route.abort());
  await page.goto("/");
  const figure = sameChainMedian(raw);
  await expect(page.getByTestId("latency")).toContainText(figure === null ? "—" : figure.text);
  await expect(page.getByTestId("latency")).toContainText("PAYMENT → RESULT");
  await expect(page.getByRole("link", { name: "See the proof" })).toHaveAttribute("href", "/proof");
});

test("old deep link to a rule-writer section on / goes to the same section on /app", async ({ page }) => {
  await page.route("https://d8j0ntlcm91z4.cloudfront.net/**", (route) => route.abort());
  await page.goto("/#rules-title");
  await page.waitForURL("**/app#rules-title");
  await expect(page.getByRole("heading", { name: "Rules made in this browser" })).toBeVisible();
});
