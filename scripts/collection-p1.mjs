import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const base = process.env.APP_URL ?? "http://127.0.0.1:3000";
const catalog = JSON.parse(await readFile("apps/web/features/catalog/data/catalog.json", "utf8"));
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN ?? "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 950 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const go = async (path) => {
    await page.goto(base + path, { timeout: 60_000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
  };
  await page.clock.setFixedTime(new Date("2026-12-16T12:00:00+07:00"));
  await go("/collections");
  await page.locator(".ds-collections a").first().waitFor();
  assert.equal(await page.locator(".ds-collections a").count(), 8);
  await go("/collections/detail?id=holiday");
  await page.getByText("Bộ sưu tập này hiện chưa được công bố.").waitFor();
  await page.clock.setFixedTime(new Date("2026-12-24T00:00:00+07:00"));
  await go("/collections");
  await page.locator(".ds-collections a").first().waitFor();
  await page.getByRole("link", { name: "Quà tặng cuối năm" }).waitFor();
  await page.clock.setFixedTime(new Date("2027-01-01T00:00:00+07:00"));
  await go("/collections/detail?id=holiday");
  await page.getByText("Bộ sưu tập này hiện chưa được công bố.").waitFor();

  await page.evaluate((catalog) => {
    const updates = catalog
      .filter((p) => p.id === "0" || p.id === "28")
      .map((p) => ({ ...p, discontinued: true }));
    localStorage.setItem("enab.published", JSON.stringify(updates));
  }, catalog);
  await go("/collections/detail?category=Công+nghệ");
  const section = page.locator("#collection-products");
  await section
    .getByRole("link", { name: /tai nghe/i })
    .first()
    .waitFor();
  assert.equal(await section.locator(".tile").count(), 7);
  assert.equal(await section.locator('a[href="/product/0"]').count(), 0);
  assert.equal(await section.locator('a[href="/product/76"]').count(), 0);
  assert.equal(
    await section.getByRole("button", { name: "Hết hàng" }).count(),
    1,
  );
  await page.getByRole("link", { name: "Xem 7 sản phẩm" }).click();
  assert.equal(new URL(page.url()).hash, "#collection-products");
  if (process.env.EVIDENCE) {
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: process.env.EVIDENCE + "/p1-collection.jpg",
      quality: 85,
    });
  }

  await go("/collections/detail?id=food");
  await page.getByText("Bộ sưu tập này hiện chưa có sản phẩm.").waitFor();
  await page
    .getByRole("link", { name: "Khám phá danh mục", exact: true })
    .click();
  await page.waitForURL("**/categories");
  assert.deepEqual(errors, []);
  console.log(
    "Collection windows, legacy link, curated products, discontinued exclusion and empty recovery passed.",
  );
} finally {
  await browser.close();
}
