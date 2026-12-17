import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const base = process.env.APP_URL || "http://127.0.0.1:3000";
const output = process.env.SELLER_SCREENSHOTS;
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const visit = (path) =>
    page.goto(base + path, { waitUntil: "domcontentloaded" });
  const heading = (name) =>
    page.getByRole("heading", { level: 1, name, exact: true });
  const button = (name) => page.getByRole("button", { name, exact: true });
  async function shot(name) {
    if (!output) return;
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.screenshot({
      path: `${output}/${name}.jpg`,
      quality: 90,
      animations: "disabled",
    });
  }

  await visit("/seller?section=products");
  await heading("Điều kiện bán hàng").waitFor();
  assert.equal(await button("Đăng sản phẩm").count(), 0);
  await shot("seller-conditions");
  await page.getByLabel("Email dùng thử").fill("applicant@example.com");
  await button("Đăng nhập dùng thử").click();
  await heading("Đăng ký gian hàng").waitFor();
  await page.getByLabel("Chủ thể đăng ký").selectOption("Người bán trực tiếp");
  await page
    .getByLabel("Tên người đăng ký hoặc tổ chức (mẫu)")
    .fill("Người bán thử");
  await page
    .getByLabel("Căn cứ quyền bán hoặc đại diện")
    .fill("Sản phẩm thủ công mẫu.");
  await button("Gửi hồ sơ mẫu").click();
  await heading("Tiến độ hồ sơ bán hàng").waitFor();
  await visit("/seller?section=orders");
  await heading("Tiến độ hồ sơ bán hàng").waitFor();
  assert.equal(
    await page.getByText("Đang chờ xét duyệt.").getAttribute("aria-current"),
    "step",
  );
  await page.setViewportSize({ width: 390, height: 850 });
  await shot("seller-pending-mobile");

  await page.evaluate(() =>
    localStorage.setItem(
      "enab.buyer-session",
      JSON.stringify("unrelated@example.com"),
    ),
  );
  await page.reload({ waitUntil: "domcontentloaded" });
  await heading("Đăng ký gian hàng").waitFor();
  assert.equal(
    await page.getByLabel("Tên người đăng ký hoặc tổ chức (mẫu)").inputValue(),
    "",
  );

  await page.evaluate(() => localStorage.removeItem("enab.buyer-session"));
  await visit("/seller");
  await heading("Điều kiện bán hàng").waitFor();
  await page.setViewportSize({ width: 1440, height: 1000 });
  await button("Mở tài khoản mẫu Nhà Mây").click();
  await heading("Tổng quan gian hàng").waitFor();
  assert.equal(
    await page.locator(".seller-shop span").last().textContent(),
    "Nhà Mây",
  );
  await shot("seller-approved");
  await visit("/seller?section=onboarding");
  assert.equal(
    await page
      .getByRole("link", { name: "Xem gian hàng công khai" })
      .getAttribute("href"),
    "/store?shopId=nha-may",
  );
  await visit("/seller?section=shop");
  await heading("Gian hàng").waitFor();
  await page
    .getByLabel("Giới thiệu gian hàng")
    .fill("Xưởng mây tre thủ công mẫu.");
  await page
    .getByLabel("Chính sách giao hàng và đổi trả")
    .fill("Đổi trả theo điều kiện mẫu.");
  await button("Lưu hồ sơ công khai mẫu").click();
  assert.equal(
    await page.evaluate(
      () =>
        JSON.parse(localStorage.getItem("enab:seller:shop:nha-may")).fields
          .policy,
    ),
    "Đổi trả theo điều kiện mẫu.",
  );
  await visit("/store?shopId=nha-may&tab=about");
  await page.getByText("Đổi trả theo điều kiện mẫu.").waitFor();
  await page.getByText("Xưởng mây tre thủ công mẫu.").waitFor();
  assert.deepEqual(errors, []);
  console.log("Seller Hub routing and profile storage passed.");
} finally {
  await browser.close();
}
