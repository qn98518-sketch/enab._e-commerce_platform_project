import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const byName = (name) => page.getByRole("button", { name, exact: true });
  const visit = async (path) => {
    await page.goto(base + path, { timeout: 60000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
  };
  async function shot(name) {
    await page.locator("main h1").first().waitFor();
    assert.equal(await page.locator(".biz-bar nav").count(), 1);
    assert.equal(
      await page.locator(".shopnav, .bottomnav, .topbar").count(),
      0,
    );
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll("main img")].map((i) => i.decode()),
      );
    });
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
    for (const width of [1440, 390, 320, 768]) {
      await page.setViewportSize({
        width,
        height: width === 1440 ? 1050 : 900,
      });
      for (const zoom of [100, 200]) {
        await page.evaluate(
          (zoom) => (document.documentElement.style.fontSize = zoom + "%"),
          zoom,
        );
        const delta = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (delta > 1) errors.push([name, width, zoom, delta]);
        if (zoom === 100 && [1440, 390].includes(width)) {
          await page.waitForTimeout(140);
          await page.screenshot({
            path:
              "screenshots/" + name + (width === 390 ? "-390" : "") + ".png",
            animations: "disabled",
            fullPage: ![
              "business-catalog",
              "business-profile",
              "business-suppliers",
            ].includes(name),
          });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.evaluate(
      () => (document.documentElement.style.fontSize = "100%"),
    );
    console.log(name, page.url());
    if (
      process.env.A11Y === "1" ||
      process.env.A11Y?.split(",").includes(name)
    ) {
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      for (const v of axe.violations)
        errors.push([name, v.id, v.nodes[0].target, v.nodes[0].failureSummary]);
    }
  }
  await visit("/business");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page
        .locator('.eco [aria-current="page"][href="/business"]')
        .isVisible(),
    );
    await byName("Trợ năng").click();
    await page.locator("dialog[open] .preferences").waitFor();
    await page.keyboard.press("Escape");
    await byName("Mở menu").click();
    await page.locator("dialog[open] .menuLinks").waitFor();
    if (width !== 320) {
      await page.screenshot({
        path:
          "screenshots/business-menu" + (width === 390 ? "-390" : "") + ".png",
        animations: "disabled",
      });
    }
    await page.keyboard.press("Escape");
    await page.locator('.eco a[href="/"]').click();
    await page.locator(".campaign").waitFor();
    assert.equal(await page.locator(".biz-bar").count(), 0);
    assert.equal(await page.locator(".topbar").count(), 1);
    await page.goBack();
    await page.locator(".biz-hero").waitFor();
  }
  await shot("business");
  await page.getByText("Tất cả sản phẩm", { exact: true }).click();
  await shot("business-catalog");
  await page.locator(".biz-filters select").selectOption({ label: "Thủ công" });
  await page.locator(".biz-filters input[type=search]").fill("no-such-product");
  await byName("Xóa bộ lọc").click();
  await page.locator(".biz-bar nav").getByText("Nhà cung cấp").click();
  await shot("business-suppliers");
  await page.locator(".biz-filters input[type=search]").fill("nha may");
  await page.locator(".biz-filters input[type=checkbox]").check();
  assert.equal(await page.locator(".biz-company").count(), 1);
  await page.locator(".biz-company").click();
  await shot("business-profile");
  await page.locator('.biz-item a[href*="product=1"]').first().click();
  const form = page.locator(".rq-compose form");
  assert.equal(await form.locator("select").inputValue(), "1");
  const date = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
  await form.locator("[type=number]").fill("0");
  await form.locator("[type=date]").fill(date);
  await form.locator('[placeholder="Ví dụ Hà Nội"]').fill("Hà Nội");
  await form
    .locator("textarea")
    .fill("Đóng gói riêng từng túi, kèm thiệp cảm ơn.");
  await byName("Kiểm tra yêu cầu").click();
  assert.equal(await form.evaluate((el) => el.checkValidity()), false);
  await form.locator("[type=number]").fill("120");
  await byName("Trợ năng").click();
  await page.locator("dialog[open] .preferences").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await form.locator("[type=number]").inputValue(), "120");
  await shot("business-rfq");
  await byName("Kiểm tra yêu cầu").click();
  await shot("business-review");
  await byName("Gửi yêu cầu báo giá").click();
  await page.waitForURL("**/*sent=1*");
  await shot("business-sent");
  const id = new URL(page.url()).searchParams.get("id");
  assert.ok(id);
  await visit("/seller");
  await byName("Yêu cầu báo giá").click();
  await page.getByText(id, { exact: false }).first().waitFor();
  await shot("business-inbox");
  await byName("Xác nhận khả năng cung ứng").click();
  await byName("Soạn báo giá").click();
  await page.locator("[name=unitPrice]").fill("215000");
  await page.locator("[name=delivery]").fill(date);
  await page
    .locator("[name=terms]")
    .fill("Giao tại Hà Nội, đã bao gồm phí vận chuyển và thiệp.");
  await shot("business-reply");
  await byName("Gửi báo giá").click();
  await page.locator(".biz-bar nav").getByText("Yêu cầu của tôi").click();
  await page.reload();
  await page
    .getByText(/25\.800\.000/)
    .first()
    .waitFor();
  await shot("business-quote");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("enab.orders")),
    null,
  );
  console.log("Browser, layout and enabled accessibility checks", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
