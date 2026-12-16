import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
const page = await browser.newPage();
const base = process.env.APP_URL || "http://localhost:3000";
try {
  await page.goto(`${base}/product/1`, { waitUntil: "networkidle" });
  await page.locator(".detail").getByRole("button", { name: "Thêm vào giỏ", exact: true }).click();
  await page.getByRole("heading", { name: "Đăng nhập thử nghiệm" }).waitFor();
  await page.getByRole("button", { name: "Người mua thử nghiệm" }).click();
  await page.getByRole("heading", { name: "Túi xách đan họa tiết" }).waitFor();
  await page.locator(".detail").getByRole("button", { name: "Thêm vào giỏ", exact: true }).click();
  await page.goto(`${base}/cart`, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Tiếp tục thanh toán" }).click();
  await page.getByLabel("Họ và tên").fill("Khách thử nghiệm");
  await page.getByLabel("Số điện thoại").fill("0900000000");
  await page.getByLabel("Địa chỉ", { exact: true }).fill("Địa chỉ mẫu");
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Hà Nội");
  await page.getByRole("button", { name: "Xem lại đơn hàng" }).click();
  await page.getByRole("button", { name: "Xác nhận đặt đơn thử" }).click();
  const gate = page.locator(".policy-gate");
  await gate.getByRole("heading", { name: "Xem chính sách trước khi tiếp tục" }).waitFor();
  assert.equal(await gate.getByRole("button", { name: "Tiếp tục", exact: true }).isDisabled(), true);
  for (const details of await gate.locator("details").all()) {
    await details.locator("summary").click();
    await details.locator(".policy-scroll").evaluate((element) => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event("scroll", { bubbles: true })); });
  }
  await gate.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await page.getByRole("heading", { name: "Đặt hàng thành công!" }).waitFor();
  const receipt = await page.evaluate(() => JSON.parse(localStorage.getItem("enab.demo-policy-acceptance.buyer")));
  assert.equal(receipt.policies.length, 7);
  console.log("Guest cart gate, demo sign-in, policy review and sample checkout passed.");
} finally { await browser.close(); }
