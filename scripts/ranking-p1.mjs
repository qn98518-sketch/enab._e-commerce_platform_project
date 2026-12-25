import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const products = JSON.parse(
  await readFile("apps/web/features/catalog/data/catalog.json", "utf8"),
);
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 990 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const visit = async (path) => {
    await page.goto(base + path, { timeout: 60000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
    await page.evaluate(() => document.fonts.ready);
  };
  const ids = () =>
    page
      .locator(".listing .pLink")
      .evaluateAll((links) =>
        links.map((link) => link.pathname.split("/").pop()),
      );
  const capture = async (name) => {
    if (process.env.EVIDENCE)
      await page.screenshot({
        path: process.env.EVIDENCE + "/" + name + ".jpg",
        quality: 88,
      });
  };
  await visit("/products?sort=new");
  assert.deepEqual(
    await ids(),
    products
      .toSorted((a, b) => Date.parse(b.publishedAt) - Date.parse(a.publishedAt))
      .slice(0, 12)
      .map((p) => p.id),
  );
  const option = page.locator('option[value="best"]');
  assert.equal(await option.count(), 0);
  await capture("p1-new");
  const rows = products.map((p, i) => ({
    ...p,
    eligibleSales: {
      from: "2026-11-01",
      through: "2026-11-30",
      units: [0, 3, 21, 8, 7, 2][i] ?? 0,
    },
  }));
  const seed = async (items) =>
    page.evaluate(
      (items) => localStorage.setItem("enab.published", JSON.stringify(items)),
      items,
    );
  await seed(rows);
  await visit("/products?sort=best");
  await page.locator(".sales-period").waitFor();
  assert.deepEqual(await ids(), ["2", "3", "4", "1", "5"]);
  assert.match(
    await page.locator(".sales-period").innerText(),
    /01.11.2026.*30.11.2026/,
  );
  await capture("p1-best-fixture");
  await visit("/");
  await page.locator('a[href="/products?sort=best"]').waitFor();
  rows[1].eligibleSales.through = "2026-11-29";
  await seed(rows);
  await visit("/products?sort=best");
  assert.equal(await option.count(), 0);
  assert.equal(await page.locator(".sales-period").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS publication dates, absent data, period sales, zero sales exclusions, mismatched periods",
  );
} finally {
  await browser.close();
}
