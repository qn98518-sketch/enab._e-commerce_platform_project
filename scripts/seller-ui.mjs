import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

// Run against the local demo API and an isolated test database only.
const base = process.env.APP_URL || "http://localhost:3000";
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
const name = `Sản phẩm giao diện ${randomUUID().slice(0, 8)}`;
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
const page = await browser.newPage();
try {
  await page.goto(base + "/sign-in", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Người bán thử nghiệm" }).click();
  await page.goto(base + "/seller", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Đăng sản phẩm", exact: true }).first().click();
  await page.locator("#seller-field-name").fill(name);
  await page.locator("#seller-field-category").selectOption({ label: "Thủ công" });
  await page.locator("#seller-field-description").fill("Sản phẩm dùng cho thử nghiệm.");
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await page.locator("#seller-field-image").setInputFiles("apps/web/public/tote.jpg");
  await page.locator("#seller-field-alt").fill("Túi thử nghiệm");
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  await page.locator("#seller-field-price").fill("1000");
  await page.locator("#seller-field-stock").fill("1");
  await page.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  const submitted = page.waitForResponse((response) => response.url().includes("/drafts/") && response.url().endsWith("/submit"));
  await page.getByRole("button", { name: "Gửi để duyệt" }).click();
  assert.equal((await submitted).ok(), true);
  await page.getByText(/Đã gửi sản phẩm để duyệt/).waitFor();
  const submissions = await (await fetch(api + "/submissions", { headers: { "x-demo-role": "reviewer" } })).json();
  const item = submissions.find((submission) => submission.snapshot.name === name);
  assert.equal(item.status, "pending");
  assert.equal((await fetch(`${api}/product-images/${item.snapshot.image.slice(6)}`)).status, 404);
  assert.equal((await fetch(`${api}/product-images/${item.snapshot.image.slice(6)}/review`, { headers: { "x-demo-role": "buyer" } })).status, 403);
  assert.equal((await fetch(`${api}/product-images/${item.snapshot.image.slice(6)}/review`, { headers: { "x-demo-role": "reviewer" } })).status, 200);
  const products = await (await fetch(api + "/products")).json();
  assert.equal(products.some((product) => product.name === name), false);
  const approval = await fetch(`${api}/submissions/${item.id}/decision`, { method: "POST", headers: { "x-demo-role": "reviewer", "content-type": "application/json" }, body: JSON.stringify({ action: "approved" }) });
  assert.equal(approval.status, 201);
  const publishedImage = await fetch(`${api}/product-images/${item.snapshot.image.slice(6)}`);
  assert.equal(publishedImage.status, 200);
  assert.equal(publishedImage.headers.get("content-type"), "image/jpeg");
  console.log("Seller UI: private image upload, pending submission and approved-image publication passed against PostgreSQL.");
} finally { await browser.close(); }
