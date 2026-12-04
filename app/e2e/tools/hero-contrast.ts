import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { chromium, type Page } from "@playwright/test";

const OUT = fileURLToPath(new URL("../../../docs/design/hero-readability/contrast.json", import.meta.url));
const VIDEO_HOST = "https://d8j0ntlcm91z4.cloudfront.net/**";
const NAVY = [30, 50, 90] as const;
const SUBTITLE_ALPHA = 0.85;
const FRAMES = [1, 5, 9, "poster"] as const;
const VIEWPORTS = [{ width: 390, height: 844 }, { width: 1440, height: 900 }] as const;
const OLD_PHONE_HAZE = `@media (max-width: 47.99rem) { .hero-haze {
  background: radial-gradient(closest-side, rgba(255,255,255,0.55) 0%, rgba(255,255,255,0.55) 45%, rgba(255,255,255,0.45) 65%, rgba(255,255,255,0.2) 85%, rgba(255,255,255,0) 100%) !important;
  -webkit-mask-image: radial-gradient(closest-side, #000 65%, transparent 100%) !important;
  mask-image: radial-gradient(closest-side, #000 65%, transparent 100%) !important; } }`;

function luminance(rgb: readonly number[]): number {
  const [r, g, b] = rgb.map((value) => {
    const c = value / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * (r ?? 0) + 0.7152 * (g ?? 0) + 0.0722 * (b ?? 0);
}

function contrast(bg: readonly number[]): number {
  const text = NAVY.map((value, index) => SUBTITLE_ALPHA * value + (1 - SUBTITLE_ALPHA) * (bg[index] ?? 0));
  const [a, b] = [luminance(text), luminance(bg)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

async function measure(page: Page): Promise<{ readonly min: number; readonly p5: number; readonly median: number }> {
  await page.addStyleTag({ content: "h1, h1 + p { color: transparent !important; text-shadow: none !important; }" });
  await page.waitForTimeout(300);
  const box = await page.locator("h1 + p").boundingBox();
  if (box === null) throw new Error("no subtitle");
  const png = (await page.screenshot({ clip: box })).toString("base64");
  const data = await page.evaluate(async (encoded) => {
    const bitmap = await createImageBitmap(await (await fetch(`data:image/png;base64,${encoded}`)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const context = canvas.getContext("2d");
    if (context === null) throw new Error("no 2d context");
    context.drawImage(bitmap, 0, 0);
    return Array.from(context.getImageData(0, 0, bitmap.width, bitmap.height).data);
  }, png);
  const ratios: number[] = [];
  for (let i = 0; i < data.length; i += 4) ratios.push(contrast([data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]));
  ratios.sort((a, b) => a - b);
  const at = (q: number) => Math.round((ratios[Math.floor(q * (ratios.length - 1))] ?? 0) * 100) / 100;
  return { min: at(0), p5: at(0.05), median: at(0.5) };
}

async function frame(base: string, viewport: { readonly width: number; readonly height: number }, at: number | "poster", oldHaze: boolean) {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport });
  if (at === "poster") await page.route(VIDEO_HOST, (route) => route.abort());
  await page.goto(`${base}/`, { waitUntil: "load" });
  if (oldHaze) await page.addStyleTag({ content: OLD_PHONE_HAZE });
  if (at !== "poster") {
    await page.evaluate(async (seconds) => {
      const video = document.querySelector("video");
      if (video === null) throw new Error("no video");
      video.pause();
      if (video.readyState < 2) await new Promise((resolve) => { video.addEventListener("loadeddata", resolve, { once: true }); });
      video.currentTime = seconds;
      await new Promise((resolve) => { video.addEventListener("seeked", resolve, { once: true }); });
    }, at);
  }
  await page.waitForTimeout(1500);
  const result = await measure(page);
  await browser.close();
  return { width: viewport.width, frame: at === "poster" ? "poster" : `${at.toString()} s`, haze: oldHaze ? "before" : "after", ...result };
}

const base = (process.argv[2] ?? "").replace(/\/$/, "");
if (!/^https?:\/\//.test(base)) throw new Error("usage: npx tsx app/e2e/tools/hero-contrast.ts <base URL>");
const rows = [];
for (const viewport of VIEWPORTS) {
  for (const at of FRAMES) {
    for (const oldHaze of viewport.width < 768 ? [true, false] : [false]) rows.push(await frame(base, viewport, at, oldHaze));
  }
}
writeFileSync(OUT, `${JSON.stringify({ kind: "hero-subtitle-contrast", baseUrl: base, measuredAt: new Date().toISOString(), textColour: "rgba(30,50,90,0.85)", rows }, null, 2)}\n`);
for (const row of rows) process.stdout.write(`${row.width.toString()} ${row.frame} ${row.haze}: min ${row.min.toString()} p5 ${row.p5.toString()} median ${row.median.toString()}\n`);
