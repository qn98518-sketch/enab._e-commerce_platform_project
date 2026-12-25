import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const [sample] = JSON.parse(
  await readFile("apps/web/features/catalog/data/catalog.json", "utf8"),
);
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 950 },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  const visit = async (path) => {
    await p.goto(base + path, { timeout: 60000 });
    await p.waitForSelector('html[style*="font-size"]', { state: "attached" });
    await p.evaluate(() => document.fonts.ready);
  };
  const shot = async (name) => {
    if (process.env.EVIDENCE)
      await p.screenshot({
        path: process.env.EVIDENCE + "/" + name + ".jpg",
        quality: 85,
      });
  };
  await visit("/");
  await p.evaluate((sample) => {
    const rows = ["a", "b", "c", "d", "e"].map((id) => ({
      ...sample,
      id,
      shopId: "artisan-" + id,
      shop: "Mây Tre",
      name: "Đèn mây " + id,
      shopBio: "Đồ mây thủ công " + id,
      shopPolicy: "Đổi trong 7 ngày tại xưởng " + id,
      verifiedUntil: id === "b" ? "2020-01-01" : "2099-01-01",
      shopStatus: id === "c" ? "suspended" : "active",
      publicationStatus: id === "d" ? "draft" : "published",
      categoryId: id === "e" ? "C04-07-01" : "C04-03-01",
    }));
    localStorage.setItem("enab.published", JSON.stringify(rows));
    localStorage.setItem(
      "enab.reviews",
      JSON.stringify([
        { productId: "a", rating: 5, text: "Sản phẩm rất đẹp", name: "An" },
      ]),
    );
    localStorage.setItem("enab.cart", JSON.stringify({ c: 1 }));
  }, sample);
  await visit("/stores?q=may+tre");
  const cards = p.locator("main .stories a");
  await cards.first().waitFor();
  assert.equal(await cards.count(), 3);
  assert.equal(
    new Set(await cards.evaluateAll((a) => a.map((x) => x.href))).size,
    3,
  );
  await p.getByRole("checkbox", { name: "Đã xác minh" }).check();
  assert.equal(await cards.count(), 1);
  await cards.first().click();
  await p.waitForURL("**/store?shopId=artisan-a");
  assert.equal(await p.locator(".tile").count(), 1);
  await p.locator('.tabs [href*="reviews"]').click();
  await p.getByText("Sản phẩm rất đẹp").waitFor();
  await visit("/store?shopId=artisan-b&tab=reviews");
  await p.getByText(/Chưa có đánh giá/).waitFor();
  assert.doesNotMatch(
    await p.locator(".ds-review").innerText(),
    /5\/5|rất đẹp/,
  );
  await visit("/store?shopId=nha-may&tab=about");
  await p.getByText(/Gửi hàng trong 2 ngày/).waitFor();
  await shot("shop-policy");
  await visit("/store?shopId=artisan-c");
  assert.equal(await p.locator(".tile button.cta:disabled").count(), 1);
  await visit("/product/c");
  assert.equal(await p.locator(".buy button:disabled").count(), 2);
  await visit("/checkout?buy=c&quantity=1");
  await p.getByText("Không thể mua sản phẩm này").waitFor();
  await visit("/cart");
  await p.getByText(/Gian hàng tạm ngừng nhận đơn mới/).waitFor();
  assert.ok(await p.locator("main button:disabled").count());
  await p.setViewportSize({ width: 390, height: 844 });
  await visit("/store?shopId=nha-may&tab=reviews");
  await p.getByText(/Chưa có đánh giá/).waitFor();
  assert.ok(
    await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
  );
  await shot("shop-mobile");
  assert.deepEqual(errors, []);
  console.log(
    "PASS duplicate names, valid badges, hidden products, policies, reviews, suspended shop and mobile layout",
  );
} finally {
  await browser.close();
}
