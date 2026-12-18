import { chromium } from "playwright";
import { strict as assert } from "node:assert";
import { mkdir } from "node:fs/promises";
const origin = process.env.APP_URL ?? "http://127.0.0.1:3295";
const folder = process.env.EVIDENCE;
if (folder) await mkdir(folder, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN ?? "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  for (const width of [1440, 390, 320]) {
    const page = await browser.newPage({
      viewport: { width, height: 940 },
      reducedMotion: "reduce",
    });
    const errors = [];
    page.setDefaultTimeout(8000);
    page.on("pageerror", (e) => errors.push(e.message));
    async function visit(path) {
      await page.goto(origin + path);
      await page.waitForSelector('html[style*="font-size"]', {
        state: "attached",
      });
      await page.evaluate(() => document.fonts.ready);
    }
    async function shot(name, locator) {
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " overflow at " + width,
      );
      if (!folder || width === 320) return;
      const target = locator ?? page;
      if (locator) await locator.scrollIntoViewIfNeeded();
      await page.evaluate(async () => {
        await Promise.all(
          [...document.querySelectorAll("main img")].map((img) => {
            img.loading = "eager";
            return img.decode().catch(() => {});
          }),
        );
      });
      await target.screenshot({
        path: folder + "/" + name + "-" + width + ".jpg",
        quality: 90,
        animations: "disabled",
        ...(!locator ? { fullPage: true } : {}),
      });
    }
    await visit("/");
    const categoryButton = page.getByRole("button", {
      name: "Danh mục",
      exact: true,
    });
    for (const dest of ["/categories", "/products"]) {
      await categoryButton.click();
      const actions = page.locator("dialog[open] .category-actions a");
      await actions.first().waitFor();
      assert.equal(await actions.count(), 2);
      if (dest === "/categories")
        await shot("05-popup", page.locator("dialog[open]"));
      await page
        .locator('dialog[open] .category-actions a[href="' + dest + '"]')
        .click();
      await page.waitForURL(origin + dest);
      await visit("/");
    }
    await shot("06-needs", page.locator(".ds-need"));
    const prev = page.getByLabel("Nhu cầu trước");
    const next = page.getByLabel("Nhu cầu tiếp theo");
    assert.ok(!(await prev.isVisible()) && (await next.isVisible()));
    await next.click();
    await prev.waitFor();
    for (let i = 0; i < 6 && (await next.isVisible()); i++) {
      const {scroll, end} = await page.locator("#home-needs-list").evaluate((el) => ({
        scroll: el.scrollLeft,
        end: el.scrollWidth - el.clientWidth - el.scrollLeft <= 2,
      }));
      if (end) break;
      await next.click();
      await page.waitForFunction(
        (x) => document.querySelector("#home-needs-list").scrollLeft > x,
        scroll,
      );
    }
    await next.waitFor({ state: "hidden" });
    await prev.click();
    await next.waitFor();
    const ecosystem = page.locator(
      'section[aria-labelledby="ecosystem-heading"]',
    );
    assert.equal(await ecosystem.locator("a").count(), 4);
    await shot("07-ecosystem", ecosystem);
    await visit("/inclusive");
    await page
      .getByRole("heading", { name: /Giá trị kinh tế và tác động xã hội/i })
      .waitFor();
    await page
      .getByRole("heading", { name: /Kết nối cơ hội kinh doanh/i })
      .waitFor();
    assert.equal(
      await page
        .locator("main #ecosystem-heading,main .ds-impact,main .ds-business")
        .count(),
      0,
    );
    await shot("08-10-inclusive");
    await visit("/offers");
    const deals = page.locator(".offer-products .tile");
    assert.equal(await deals.count(), 10);
    assert.equal(await deals.locator("button:disabled").count(), 0);
    await shot("11-offers");
    await page.getByRole("button", { name: "Xem thêm sản phẩm" }).click();
    assert.equal(await deals.count(), 20);
    await visit("/business?view=catalog");
    const products = page.locator(".biz-item");
    assert.equal(await products.count(), 12);
    await shot("12-catalog");
    const pagination = page.locator(".biz-pagination");
    const first = await products.first().innerText();
    await pagination.getByLabel("Trang sau").click();
    assert.notEqual(await products.first().innerText(), first);
    assert.equal(
      await pagination.locator('[aria-current="page"]').innerText(),
      "2",
    );
    const tabs = page.locator(".biz-need-picker");
    await tabs.getByText("Quà tặng", { exact: true }).click();
    assert.equal(
      await pagination.locator('[aria-current="page"]').innerText(),
      "1",
    );
    assert.equal(await tabs.locator('[aria-pressed="true"]').count(), 1);
    await shot("12-gift");
    const category = page.locator(".biz-filters select");
    await category.selectOption({ label: "Thủ công" });
    const verified = page.locator('.biz-filters input[type="checkbox"]');
    await verified.check();
    assert.ok((await products.count()) > 0);
    await shot("12-filtered");
    await tabs.getByText("Văn phòng phẩm", { exact: true }).click();
    assert.equal(await products.count(), 0);
    assert.ok(await verified.isChecked());
    assert.equal(
      await category.locator("option:checked").textContent(),
      "Thủ công",
    );
    await page.getByRole("button", { name: /Xóa bộ lọc/i }).click();
    assert.equal(await products.count(), 12);
    await visit("/business?view=suppliers");
    await page.locator(".biz-company").first().waitFor();
    assert.ok((await page.locator(".biz-company").count()) <= 12);
    await shot("13-suppliers");
    assert.deepEqual(errors, []);
    console.log("BA checks passed", width);
    await page.close();
  }
} finally {
  await browser.close();
}
