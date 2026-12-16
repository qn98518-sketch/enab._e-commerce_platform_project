import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import assert from "node:assert/strict";
const app = process.env.APP_URL || "http://127.0.0.1:3000";
const products = JSON.parse(
  await readFile("apps/web/features/catalog/data/catalog.json", "utf8"),
);
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
try {
  const c = await browser.newContext({ reducedMotion: "reduce" });
  const p = await c.newPage();
  p.setDefaultTimeout(10000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(app);
  await p.evaluate(
    ([item, second]) => {
      const save = (key, value) =>
        localStorage.setItem(key, JSON.stringify(value));
      const created = new Date().toISOString(),
        date = new Date(Date.now() + 86400000 * 14).toISOString().slice(0, 10);
      save("enab.cart", { [item.id]: 1, [second.id]: 2 });
      save("enab.orders", [
        {
          id: "EN-DEMO01",
          items: [{ ...item, quantity: 1 }],
          total: item.price + 30000,
          subtotal: item.price,
          shipping: 30000,
          discount: 0,
          payment: "cod",
          createdAt: created,
        },
      ]);
      save(
        "enab-rfqs-v1",
        [item, second].map((item, i) => ({
          id: "RFQ-DEMO0" + i,
          item,
          quantity: 120,
          province: "Hà Nội",
          date,
          created,
          status: "quoted",
          notes: "Đóng gói riêng từng sản phẩm.",
          quote: {
            unitPrice: Math.round(item.price * 0.9),
            terms: "Giá mẫu chưa bao gồm vận chuyển.",
            delivery: date,
          },
        })),
      );
    },
    [products[1], products[12]],
  );
  const visit = async (path) => {
    await p.goto(app + path, { timeout: 30000 });
    await p.waitForSelector('html[style*="font-size"]', { state: "attached" });
    await p.waitForTimeout(160);
  };
  async function shoot(name) {
    await p.evaluate(async () => {
      await document.fonts.ready;
      for (const img of document.images) {
        img.loading = "eager";
        await img.decode();
      }
    });
    for (const width of [1440, 390, 320]) {
      await p.setViewportSize({ width, height: 920 });
      await p.waitForTimeout(115);
      await p.evaluate(() => {
        document.activeElement.blur();
        window.scrollTo(0, 0);
      });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        name + " " + width,
      );
      if (width !== 320)
        await p.screenshot({
          path: "screenshots/sitemap/" + name + "-" + width + ".jpg",
          quality: 84,
          fullPage: true,
          animations: "disabled",
        });
    }
    console.log(name);
  }
  for (const [name, path] of Object.entries({
    basket: "/cart",
    paymentForm: "/checkout",
    order: "/account?view=order&id=EN-DEMO01",
    tracking: "/account?view=tracking&id=EN-DEMO01",
    rate: "/account?view=review&id=EN-DEMO01&product=1",
  })) {
    await visit(path);
    await shoot(name);
  }
  await p
    .locator("textarea[name=text]")
    .fill("Túi đan chắc tay, quai vừa vai.");
  await p.locator(".buyer-form button[type=submit]").click();
  await p.waitForURL("**/account?view=reviews");
  await shoot("rated");
  await visit("/store?shop=Nhà+Mây&tab=reviews");
  await p.getByText(/Túi đan chắc tay/).waitFor();
  await visit("/account?view=request&id=EN-DEMO01");
  await p.locator("[name=reason]").selectOption({ index: 1 });
  await p
    .locator("textarea[name=detail]")
    .fill("Màu túi khác với sản phẩm đã chọn.");
  await shoot("requestReturn");
  await p.locator(".buyer-form button[type=submit]").click();
  await p.waitForURL("**/account?view=return&id=*");
  await shoot("returnDetail");
  await visit("/business?view=requests");
  await p.locator(".rq-workspace>details.rq-extra summary").click();
  for (const check of await p
    .locator("details.rq-extra input[type=checkbox]")
    .all())
    await check.check();
  await p.locator(".rq-compare").waitFor();
  assert.equal(await p.locator(".rq-compare article").count(), 2);
  await p.locator(".rq-detail .rq-extra summary").click();
  await shoot("compare");
  await visit("/admin?section=login");
  await p.locator("select[name=role]").selectOption("Chỉ xem");
  await p.getByRole("button", { name: "Mở phiên mẫu" }).click();
  await p.waitForURL("**/admin");
  await visit("/admin?section=access");
  assert.equal(await p.locator("select[name=role]").inputValue(), "Chỉ xem");
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
