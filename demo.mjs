import { chromium } from "playwright-core";
import { mkdirSync } from "node:fs";
const dir = "/tmp/frames";
mkdirSync(dir, { recursive: true });
const browser = await chromium.launch({ executablePath: "/usr/bin/google-chrome", args: ["--no-sandbox", "--disable-gpu"] });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
let frame = 0;
let running = true;
async function capture() {
  while (running) {
    try {
      await page.screenshot({ path: `${dir}/f${String(frame).padStart(3, "0")}.png` });
      frame += 1;
    } catch {}
    await new Promise((r) => setTimeout(r, 450));
  }
}
const captureTask = capture();
await page.goto("https://tokentrim-two-eta.vercel.app/", { waitUntil: "load" });
await page.waitForTimeout(2200);
await page.getByRole("button", { name: "Load example" }).click();
await page.waitForTimeout(1800);
await page.getByRole("button", { name: "Show my savings" }).click();
await page.waitForURL(/\/report\//, { timeout: 30000 });
await page.waitForTimeout(2500);
await page.mouse.wheel(0, 700);
await page.waitForTimeout(1800);
await page.mouse.wheel(0, 700);
await page.waitForTimeout(1800);
await page.mouse.wheel(0, 700);
await page.waitForTimeout(1500);
running = false;
await captureTask;
await browser.close();
console.log("frames", frame);
