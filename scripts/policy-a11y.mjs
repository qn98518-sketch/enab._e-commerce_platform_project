import "./require-disposable.mjs";
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";

const base = process.env.APP_URL || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
const page = await context.newPage();
try {
  await page.goto(base + "/sign-in", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Người mua thử nghiệm" }).click();
  await page.goto(base + "/product/1", { waitUntil: "networkidle" });
  await page.locator(".detail").getByRole("button", { name: "Mua ngay", exact: true }).click();
  await page.getByLabel("Họ và tên").fill("Khách mẫu");
  await page.getByLabel("Số điện thoại").fill("0900000000");
  await page.getByLabel("Địa chỉ", { exact: true }).fill("Địa chỉ mẫu");
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Hà Nội");
  await page.getByRole("button", { name: "Xem lại đơn hàng" }).click();
  await page.getByRole("button", { name: "Xác nhận đặt đơn thử" }).click();
  const gate = page.locator(".policy-gate");
  await gate.getByRole("heading", { name: "Xem chính sách trước khi tiếp tục" }).waitFor();
  assert.equal(await gate.getByRole("button", { name: "Tiếp tục", exact: true }).isDisabled(), true);
  for (const details of await gate.locator("details").all()) {
    await details.locator("summary").focus();
    await page.keyboard.press("Enter");
    await details.locator(".policy-scroll").focus();
    await page.keyboard.press("End");
    await details.locator("summary").getByText("Đã xem đến cuối").waitFor();
  }
  assert.equal(await gate.getByRole("button", { name: "Tiếp tục", exact: true }).isEnabled(), true);
  const result = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(result.violations.filter((violation) => ["serious", "critical"].includes(violation.impact)).map((violation) => violation.id), []);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1), false);
  console.log("Mobile policy gate: keyboard-only review and automated accessibility checks passed.");
} finally { await context.close(); await browser.close(); }
