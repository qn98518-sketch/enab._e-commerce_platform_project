import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
await mkdir("screenshots", { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1050 },
  reducedMotion: "reduce",
});
const p = await context.newPage(),
  base = process.env.APP_URL || "http://localhost:3000";
p.setDefaultTimeout(15000);
const errors = [];
p.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
p.on("response", (r) => {
  if (r.status() >= 400) errors.push(r.status() + r.url());
});
const btn = (name) => p.getByRole("button", { name, exact: true });
async function visit(path) {
  await p.goto(base + path, { waitUntil: "load", timeout: 30000 });
  await p.waitForSelector('html[style*="font-size"]', { state: "attached", timeout: 30000 }).catch(async (error) => {
    console.error("Page did not initialize", path, await p.title(), errors);
    throw error;
  });
  await p.evaluate(() => document.fonts.ready);
}
async function shot(name) {
  await p.waitForTimeout(200);
  await p.evaluate(() =>
    Promise.all(
      Array.from(document.images)
        .filter((i) => i.loading !== "lazy" || i.y < innerHeight)
        .map((i) => i.decode().catch(() => {})),
    ),
  );
  await p.screenshot({
    path: "screenshots/" + name + ".png",
    animations: "disabled",
  });
  console.log(name, p.url().slice(base.length));
}
async function axe() {
  const results = await new AxeBuilder({ page: p })
    .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
    .analyze();
  for (const v of results.violations)
    console.log(
      p.url(),
      v.id,
      v.nodes[0].target,
      v.nodes[0].failureSummary?.slice(0, 140),
    );
}
try {
  await visit("/");
  await shot("home-1440");
  await p.screenshot({ path: "screenshots/home-full.png", fullPage: true });
  await axe();
  await p.locator("#query").fill("tui xach");
  await p.locator("#query").press("Enter");
  await p.locator(".tile").first().waitFor();
  assert.equal(await p.locator(".tile").count(), 1);
  await p.locator(".pLink").first().click();
  await p.locator(".choices").waitFor();
  await shot("product");
  await axe();
  await btn("Thêm vào giỏ").first().click();
  await p.getByRole("link", { name: "Xem giỏ" }).click();
  await btn("Tiếp tục thanh toán").waitFor();
  await shot("cart");
  await p.setViewportSize({ width: 390, height: 900 });
  await shot("cart-filled-390");
  await p.setViewportSize({ width: 1440, height: 1050 });
  await p.locator(".ck-voucher input").fill("ENAB10");
  await p.locator(".ck-voucher input").press("Enter");
  await btn("Tiếp tục thanh toán").click();
  for (const [i, v] of [
    "Nguyễn Minh Anh",
    "0900000000",
    "12 Đường Mẫu",
    "Hà Nội",
  ].entries())
    await p.locator("#ck-checkout-form input:not([type=radio])").nth(i).fill(v);
  await shot("checkout");
  await p.setViewportSize({ width: 390, height: 900 });
  await shot("checkout-390");
  await p.setViewportSize({ width: 1440, height: 1050 });
  await axe();
  await btn("Xem lại đơn hàng").click();
  await btn("Xác nhận đặt đơn thử").click();
  await p.getByText("Đặt hàng thành công!").waitFor();
  await shot("success");
  assert.equal(
    await p.evaluate(
      () => JSON.parse(localStorage.getItem("enab.orders"))[0].total,
    ),
    258100,
  );
  await p.goBack();
  await p.waitForTimeout(300);
  assert.equal(await btn("Xác nhận đặt đơn thử").count(), 0);
  await visit("/shared");
  await p.locator("input[type=email]").fill("helper@example.com");
  for (const n of [
    "Tạo lời mời thử",
    "Mở vai trò người hỗ trợ",
    "Chấp nhận lời mời thử",
  ])
    await btn(n).click();
  await p.locator(".ck-invite-form select").selectOption("1");
  await btn("Thêm").click();
  await shot("shared-helper");
  await btn("Sẵn sàng để duyệt").click();
  await btn("Duyệt và thanh toán").waitFor();
  await shot("shared-review");
  await btn("Duyệt và thanh toán").click();
  await p.locator("#ck-checkout-form").waitFor();
  await visit("/product/29");
  await p.locator(".variants a").last().click();
  await p.waitForURL("**/product/31");
  assert.equal(await p.locator(".buy button:disabled").count(), 2);
  await visit("/seller");
  await btn("Mở tài khoản mẫu Nhà Mây").click();
  await btn("Đăng sản phẩm").click();
  await p.locator("#seller-field-name").fill("Giỏ mây đan thủ công");
  await p.locator("#seller-field-category").selectOption({ label: "Thủ công" });
  await p
    .locator("#seller-field-description")
    .fill("Giỏ mây có quai xách, đan từ sợi tự nhiên.");
  await shot("seller-draft");
  const proceed = () => p.locator(".seller-listing [type=submit]").click();
  await proceed();
  await p
    .locator("#seller-field-image")
    .setInputFiles("apps/web/public/craft.jpg");
  await p.locator(".seller-upload img").waitFor();
  await p.locator("#seller-field-alt").fill("Giỏ đan màu tự nhiên có quai");
  await proceed();
  await p.locator("#seller-field-price").fill("199000");
  await p.locator("#seller-field-stock").fill("10");
  await proceed();
  await shot("seller-review");
  await proceed();
  await p.getByText("Đã đăng sản phẩm lên Marketplace.").waitFor();
  await visit("/products?q=gio+may");
  await p.locator(".pLink").first().waitFor();
  assert.match(await p.locator(".pLink").first().innerText(), /Giỏ mây/);
  await visit("/messages?shop=Nhà%20Mây&product=1");
  await p.locator(".pt-chat-compose input").fill("Túi này còn hàng không ạ?");
  await btn("Gửi tin nhắn").click();
  await p.reload();
  await p.getByRole("log").getByText("Túi này còn hàng không ạ?", { exact: true }).waitFor();
  await visit("/");
  await btn("Trợ năng").click();
  await shot("accessibility");
  await p.keyboard.press("Escape");
  assert.equal(await p.locator("dialog[open]").count(), 0);
  for (const [name, path] of Object.entries({
    catalog: "/products",
    seller: "/seller",
    messages: "/messages?shop=Nhà%20Mây&product=1",
    academy: "/academy",
    community: "/community",
    business: "/business",
    admin: "/admin",
    help: "/help",
    orders: "/orders",
    account: "/account",
    stores: "/stores",
    collections: "/collections",
    offers: "/offers",
    variants: "/product/29",
    shop: "/store?shop=Nhà%20Mây",
    lesson: "/academy?lesson=listing",
    story: "/community?story=may",
    notifications: "/messages?tab=notifications",
  })) {
    await visit(path);
    await shot(name);
    if (["seller", "messages", "catalog"].includes(name)) await axe();
  }
  for (const path of [
    "/",
    "/products",
    "/product/1",
    "/seller",
    "/shared",
    "/messages",
    "/admin",
    "/business",
    "/academy",
    "/community",
    "/cart",
  ]) {
    await visit(path);
    for (const width of [1024, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 900 });
      await p.waitForTimeout(80);
      if (width === 390)
        await shot(
          path === "/" ? "home-390" : path.slice(1).replace("/", "-") + "-390",
        );
      const overflow = await p.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      );
      if (overflow > 1) errors.push([path, width, overflow]);
    }
  }
  console.log("Browser errors and overflows", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
