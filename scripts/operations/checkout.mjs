import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
const base = process.env.APP_URL || "http://127.0.0.1:3294";
const engine = process.env.ENGINE ?? "chromium";
const browser =
  engine === "firefox"
    ? await firefox.launch()
    : engine === "webkit"
      ? await webkit.launch()
      : await chromium.launch({
          executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
          args: ["--no-sandbox"],
        });
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const preview = base + "/api/checkout/preview?code=";
  assert.equal((await page.request.get(preview + "ENABOLD")).status(), 409);
  assert.equal((await page.request.get(preview + "ENAB10")).status(), 200);
  await page.goto(base + "/product/1");
  await page
    .getByRole("heading", { name: "Mô tả sản phẩm", exact: true })
    .waitFor();
  await page.locator(".merchant a[href*='messages']").click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/messages" &&
      url.searchParams.get("shopId") === "nha-may",
  );
  await page.locator("#pt-chat-draft").waitFor();
  await page.goto(base + "/products?q=tui+xach");
  await page.locator('.listing a[href="/product/1"]').waitFor();
  await page.evaluate(() => localStorage.setItem("enab.cart", '{"1":1}'));
  await page.goto(base + "/checkout");
  const fields = page.locator("#ck-checkout-form input[required]");
  for (const [i, value] of [
    "Test Buyer",
    "0900000000",
    "1 Test Street",
    "Hà Nội",
  ].entries())
    await fields.nth(i).fill(value);
  await page.getByRole("button", { name: "Xem lại đơn hàng" }).click();
  const confirm = page.getByRole("button", { name: "Xác nhận đặt đơn thử" });
  await confirm.waitFor();
  await page.context().setOffline(true);
  await confirm.click();
  await page
    .getByText(/Chưa gửi đơn/)
    .first()
    .waitFor();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("enab.orders")),
    null,
  );
  if (process.env.EVIDENCE)
    await page.screenshot({
      path: process.env.EVIDENCE + "/offline.jpg",
      fullPage: true,
    });
  await page.context().setOffline(false);
  await confirm.click();
  await page.waitForURL(base + "/success");
  const orders = await page.evaluate(() =>
    JSON.parse(localStorage.getItem("enab.orders")),
  );
  assert.equal(orders.length, 1);
  assert.equal(orders[0].items[0].shopId, "nha-may");
  assert.equal(
    orders[0].total,
    orders[0].subtotal + orders[0].shipping - orders[0].discount,
  );
  if (process.env.EVIDENCE)
    await page.screenshot({
      path: process.env.EVIDENCE + "/retry.jpg",
      fullPage: true,
    });
  console.log(
    engine,
    "Offline block and single successful retry passed",
    browser.version(),
  );
} finally {
  await browser.close();
}
