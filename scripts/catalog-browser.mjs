import assert from "node:assert/strict";
import { chromium } from "playwright";
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  let mode = "fail";
  await page.route("**/api/products", async (route) => {
    if (mode === "fail")
      return route.fulfill({ json: { success: false, data: [] } });
    if (mode === "legacy") {
      const response = await route.fetch();
      return route.fulfill({ json: (await response.json()).data });
    }
    return route.continue();
  });
  await page.goto(base + "/products?q=tui+xach");
  const retry = page.getByRole("button", { name: "Thử lại" });
  await retry.waitFor();
  mode = "normal";
  const result = page.waitForResponse(
    (r) => r.url() === base + "/api/products" && r.status() === 200,
  );
  await retry.click();
  await result;
  await page.locator('.listing a[href="/product/1"]').waitFor();
  assert.equal(await page.locator(".listing .tile").count(), 1);
  await page.evaluate(() => document.fonts.ready);
  if (process.env.EVIDENCE)
    await page.screenshot({
      path: process.env.EVIDENCE + "/catalog-api.jpg",
      quality: 86,
    });
  mode = "legacy";
  await page.reload();
  await page.waitForSelector('html[style*="font-size"]', { state: "attached" });
  await page.locator('.listing a[href="/product/1"]').waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS error envelope, retry, server catalog and legacy array");
} finally {
  await browser.close();
}
