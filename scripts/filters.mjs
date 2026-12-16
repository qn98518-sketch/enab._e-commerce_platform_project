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
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 1440 ? 1050 : 900 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(8000);
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(base + "/products?sort=asc&page=2");
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
    await page.evaluate(() => document.fonts.ready);
    const initial = await page.evaluate(() => performance.timeOrigin);
    const mobile = width < 820;
    const panel = page.locator(mobile ? "dialog .facets" : "aside .facets");
    const field = (name) => panel.locator('[name="' + name + '"]');
    const count = page.locator(".sort [role=status]");
    const sorted = products.toSorted((a, b) => a.price - b.price);
    async function verify(items) {
      assert.equal(await count.textContent(), items.length + " sản phẩm");
      assert.deepEqual(
        await page
          .locator(".listing .pLink")
          .evaluateAll((links) => links.map((a) => a.pathname)),
        items.slice(0, 12).map((p) => "/product/" + p.id),
      );
      assert.equal(await page.evaluate(() => performance.timeOrigin), initial);
      const params = new URL(page.url()).searchParams;
      assert.equal(params.get("sort"), "asc");
      assert.equal(params.has("page"), false);
      if (mobile)
        assert.equal(
          await page.locator("dialog[open] .filterCount").textContent(),
          items.length + " sản phẩm",
        );
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        ),
        0,
      );
    }
    assert.ok(await count.isVisible());
    if (mobile) await page.locator(".sort button").click();
    assert.equal(await panel.getByText("Áp dụng", { exact: true }).count(), 0);
    await panel.locator('[value="Thủ công"]').check();
    const craft = sorted.filter((p) => p.category === "Thủ công");
    await verify(craft);
    await field("made").check();
    await verify(craft.filter((p) => p.made));
    await field("max").pressSequentially("300000");
    await verify(craft.filter((p) => p.made && p.price <= 300000));
    assert.ok(
      await field("max").evaluate((el) => el === document.activeElement),
    );
    await field("max").fill("0");
    await verify([]);
    await field("max").clear();
    await field("made").uncheck();
    await verify(craft);
    await panel.locator('[type=radio][value=""]').check();
    await field("stock").check();
    await verify(sorted.filter((p) => p.stock > 0));
    await field("stock").uncheck();
    await verify(sorted);
    await panel.locator('[value="Thủ công"]').check();
    await field("max").fill("300000");
    await verify(craft.filter((p) => p.price <= 300000));
    if (width !== 320) {
      await page.evaluate(() => {
        document.activeElement?.blur();
        window.scrollTo(0, 0);
        document.querySelector("dialog")?.scrollTo(0, 0);
      });
      await page.waitForTimeout(250);
      await page.screenshot({
        path: "screenshots/filters-" + width + ".png",
        animations: "disabled",
      });
    }
    await panel.locator(".clearFilters").click();
    await verify(sorted);
    if (mobile)
      await page.getByRole("button", { name: "Đóng", exact: true }).click();
    assert.equal(await count.textContent(), products.length + " sản phẩm");
    if (width !== 320) {
      await page.goto(base + "/products");
      await page.waitForSelector('html[style*="font-size"]', {
        state: "attached",
      });
      await page.evaluate(() => document.fonts.ready);
      await page.waitForTimeout(250);
      await page.screenshot({
        path:
          width === 390
            ? "screenshots/products-390.png"
            : "screenshots/catalog.png",
        animations: "disabled",
      });
    }
    await page.goto(base + "/products?q=tui+xach&sort=asc");
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
    if (mobile) await page.locator(".sort button").click();
    await field("max").fill("1");
    assert.equal(await count.textContent(), "0 sản phẩm");
    await panel.locator(".clearFilters").click();
    assert.equal(await count.textContent(), "1 sản phẩm");
    assert.equal(new URL(page.url()).searchParams.get("q"), "tui xach");
    assert.deepEqual(errors, []);
    console.log("Passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
