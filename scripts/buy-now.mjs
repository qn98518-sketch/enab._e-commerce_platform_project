import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
const base = process.env.APP_URL || "http://127.0.0.1:3000";
try {
  const page = await browser.newPage({ reducedMotion: "reduce" });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const visit = async (path) => {
    await page.goto(base + path, { timeout: 30000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
    await page.evaluate(() => document.fonts.ready);
  };
  await visit("/");
  const btn = (name) => page.getByRole("button", { name, exact: true });
  const cards = page.locator(".landing > .catrow + .sectionTitle + .tiles");
  const first = cards.locator(".tile").first();
  const id = (await first.locator(".pLink").getAttribute("href"))
    .split("/")
    .pop();
  assert.equal(await cards.locator(".tile .purple").count(), 5);
  assert.equal(
    await cards.getByRole("button", { name: "Mua ngay", exact: true }).count(),
    5,
  );
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 3000 });
    await page.waitForTimeout(180);
    await page.evaluate(async () => {
      await Promise.all(
        [...document.images].map((i) => {
          i.loading = "eager";
          return i.decode();
        }),
      );
    });
    const clip = await page.evaluate(() => {
      const top = document
        .querySelector(".landing>.catrow")
        .previousElementSibling.getBoundingClientRect().top;
      const bottom = document
        .querySelector(".landing>.tiles")
        .getBoundingClientRect().bottom;
      return {
        x: 0,
        y: top - 10,
        width: innerWidth,
        height: bottom - top + 24,
      };
    });
    await page.screenshot({
      path: "screenshots/sitemap/featured-" + width + ".jpg",
      fullPage: true,
      clip,
      quality: 91,
    });
  }
  await page.evaluate(() => {
    localStorage.setItem("enab.cart", JSON.stringify({ 2: 2 }));
    localStorage.setItem("enab.checkout-source", JSON.stringify("shared"));
  });
  await visit("/");
  await first.getByRole("button", { name: "Mua ngay", exact: true }).click();
  await page.waitForURL("**/checkout?buy=*");
  await page.reload();
  await page.locator(".ck-item").first().waitFor();
  assert.equal(await page.locator(".ck-item").count(), 1);
  assert.equal(
    (await page.locator(".ck-item-count").innerText()).trim(),
    "× 1",
  );
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 3000 });
    await page.waitForTimeout(150);
    assert.equal(
      await page.evaluate(() => document.documentElement.scrollWidth),
      width,
    );
    await page.screenshot({
      path: "screenshots/sitemap/buy-now-" + width + ".jpg",
      quality: 90,
      fullPage: true,
      clip: await page.evaluate(() => ({
        x: 0,
        y: 0,
        width: innerWidth,
        height: Math.ceil(
          document.querySelector(".sitefoot").getBoundingClientRect().bottom +
            scrollY,
        ),
      })),
    });
  }
  for (const [i, v] of [
    "Nguyễn Minh Anh",
    "0900000000",
    "12 Đường Mẫu",
    "Hà Nội",
  ].entries())
    await page.locator("#ck-checkout-form .ck-fields input").nth(i).fill(v);
  await btn("Xem lại đơn hàng").click();
  await btn("Xác nhận đặt đơn thử").click();
  await page.waitForURL("**/success");
  const data = await page.evaluate(() =>
    ["enab.orders", "enab.cart", "enab.checkout-source"].map((k) =>
      JSON.parse(localStorage.getItem(k)),
    ),
  );
  assert.deepEqual(
    data[0][0].items.map((i) => [i.id, i.quantity]),
    [[id, 1]],
  );
  assert.deepEqual(data[1], { 2: 2 });
  assert.equal(data[2], "shared");
  await visit("/checkout?buy=31&quantity=1");
  await page.getByText("Không thể mua sản phẩm này").waitFor();
  assert.equal(await page.locator("#ck-checkout-form").count(), 0);
  await visit("/products?q=tai+nghe");
  assert.ok(await page.locator(".tile .cta:disabled").count());
  await page.locator(".tile .cta:enabled").first().click();
  await page.locator(".ck-item").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Passed: category order, featured cards, single-item checkout after refresh, saved cart, shared source, out-of-stock and search.",
  );
} finally {
  await browser.close();
}
