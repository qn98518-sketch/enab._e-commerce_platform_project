// Fresh local demo only. Publishes a fictional policy revision and consumes a test voucher.
import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import assert from "node:assert/strict";
const { Pool } = createRequire(
  new URL("../backend/api/package.json", import.meta.url),
)("pg");
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api",
  base = process.env.APP_URL || "http://127.0.0.1:3000";
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, base, process.env.DATABASE_URL])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const db = new Pool({ connectionString: process.env.DATABASE_URL });
const code = "TEST" + randomUUID().slice(0, 8).toUpperCase();
const request = async (path, role = "buyer", body) => {
  const response = await fetch(api + path, {
    method: body ? "POST" : "GET",
    headers: { "x-demo-role": role, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.ok(response.ok, path + " " + response.status);
  return response.json();
};
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const ctx = await browser.newContext({
  viewport: process.env.MOBILE
    ? { width: 390, height: 844 }
    : { width: 1280, height: 880 },
  reducedMotion: "reduce",
});
const page = await ctx.newPage();
page.setDefaultTimeout(9000);
const errors = [];
page.on("pageerror", (e) => errors.push(String(e)));
const visit = (path) =>
  page.goto(base + path, { waitUntil: "networkidle", timeout: 45000 });
const button = (name) => page.getByRole("button", { name, exact: true });
const policy = (key) => page.locator('[data-policy="' + key + '"]');
const open = async (key) => {
  const panel = policy(key);
  await panel.locator("summary").click();
  await panel.locator(".policy-body").waitFor();
  return panel.innerText();
};
const check = async () => {
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
    page.url() + " overflow",
  );
  const result = await new AxeBuilder({ page }).analyze();
  assert.deepEqual(
    result.violations
      .filter((v) => ["serious", "critical"].includes(v.impact))
      .map((v) => [v.id, v.nodes.map((n) => n.target)]),
    [],
  );
};
try {
  await db.query(
    "INSERT INTO demo_vouchers VALUES ($1,10,200000,30000,now()-interval '1 day',now()+interval '1 day')",
    [code],
  );
  await visit("/policies");
  await policy("terms").waitFor();
  assert.equal(await page.locator("[data-policy]").count(), 7);
  for (const [key, parts] of Object.entries({
    purchase: ["Tổng", "giỏ"],
    shipping: ["Việt Nam", "25.000", "40.000", "3–5", "1–2", "thất bại"],
    returns: ["7 ngày", "Shop chịu phí", "5 ngày", "ảnh"],
    protection: ["Báo cáo", "tranh chấp", "theo dõi"],
    privacy: ["30 ngày", "90 ngày", "Shop", "phiếu", "xóa"],
    accessibility: ["WCAG 2.2", "16/12/2026", "trình đọc", "văn bản"],
    terms: ["đồng ý"],
  })) {
    const text = await open(key);
    for (const part of parts) assert.ok(text.includes(part), key + " " + part);
  }
  await check();
  console.log(
    "PASS BUY-14.01–07 public sample content and mobile/desktop layout",
  );
  await page.evaluate(() =>
    sessionStorage.setItem("enab.demo-session", "buyer"),
  );
  for (const [topic, label] of [
    ["correct", "Chỉnh sửa dữ liệu cá nhân"],
    ["erase", "Xóa dữ liệu cá nhân"],
    ["barrier", "Báo rào cản trợ năng"],
    ["shipping", "Giao hàng thất bại"],
  ]) {
    await visit("/policies");
    await open(
      topic === "barrier"
        ? "accessibility"
        : topic === "shipping"
          ? "shipping"
          : "privacy",
    );
    await page.locator('a[href="/support?topic=' + topic + '"]').click();
    assert.equal(
      await page.getByLabel("Chủ đề", { exact: true }).inputValue(),
      label,
    );
    if (topic === "barrier") {
      await page
        .getByLabel("Nội dung", { exact: true })
        .fill("Keyboard test " + code);
      await button("Gửi yêu cầu").click();
      await page.locator(".communication-layout code").waitFor();
    }
  }
  console.log(
    "PASS BUY-14.02,06,07 shipping failure, privacy requests and written accessibility ticket",
  );
  for (const id of ["1", "2", "1"]) await visit("/product/" + id);
  await visit("/history");
  const links = page.locator("main article h2 a");
  await links.first().waitFor();
  assert.deepEqual(
    await links.evaluateAll((nodes) =>
      nodes.slice(0, 2).map((n) => n.getAttribute("href")),
    ),
    ["/product/1", "/product/2"],
  );
  assert.equal(
    await links.evaluateAll(
      (nodes) =>
        nodes.filter((n) => n.getAttribute("href") === "/product/1").length,
    ),
    1,
  );
  await check();
  await page.locator("main article").first().getByRole("button").click();
  await page
    .locator('main article a[href="/product/1"]')
    .waitFor({ state: "detached" });
  await button("Xóa toàn bộ lịch sử").click();
  await page.getByText("Chưa có sản phẩm đã xem.").waitFor();
  await visit("/history");
  await page.getByText("Chưa có sản phẩm đã xem.").waitFor();
  console.log(
    "PASS BUY-09.03 newest first, repeat view, individual and full deletion persisted",
  );
  await visit("/product/1");
  await page
    .locator(".detail")
    .getByRole("button", { name: "Thêm vào giỏ", exact: true })
    .click();
  await visit("/wallet");
  await page.getByText("TRIED5 · Đã dùng", { exact: true }).waitFor();
  await page.getByText("PAST15 · Hết hạn", { exact: true }).waitFor();
  await page.getByText(code + " · Còn dùng", { exact: true }).waitFor();
  await check();
  await page.getByRole("link", { name: "Dùng " + code + " trong giỏ" }).click();
  await page.locator(".ck-voucher input").waitFor();
  assert.equal(await page.locator(".ck-voucher input").inputValue(), code);
  await button("Áp dụng").click();
  await page.getByText(/Đã áp dụng mã.*25.900/).waitFor();
  await page
    .getByRole("button", { name: /Tăng số lượng/ })
    .first()
    .click();
  await page.getByText(/Giỏ đã thay đổi/).waitFor();
  await button("Áp dụng").click();
  await page.getByText(/Đã áp dụng mã.*30.000/).waitFor();
  await button("Tiếp tục thanh toán").click();
  await page.getByLabel("Họ và tên").fill("Khách mẫu");
  await page.getByLabel("Số điện thoại").fill("0900000000");
  await page.getByLabel("Địa chỉ", { exact: true }).fill("Địa chỉ mẫu");
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Hà Nội");
  await button("Xem lại đơn hàng").click();
  const before = await request("/policies/acceptances");
  await button("Xác nhận đặt đơn thử").click();
  const gate = page.locator(".policy-gate");
  await gate.waitFor();
  assert.ok(await button("Tiếp tục").isDisabled());
  await button("Từ chối và quay lại").click();
  assert.equal(
    await page.evaluate(() => localStorage.getItem("enab.orders")),
    null,
  );
  assert.deepEqual(await request("/policies/acceptances"), before);
  assert.equal(
    (await request("/preferences/vouchers")).find((v) => v.code === code)
      .status,
    "available",
  );
  await button("Xác nhận đặt đơn thử").click();
  await gate.waitFor();
  for (const details of await gate.locator("details").all()) {
    assert.ok(await button("Tiếp tục").isDisabled());
    await details.locator("summary").press("Enter");
    await details.locator(".policy-scroll").press("End");
    await details.locator("summary").getByText("Đã xem đến cuối").waitFor();
  }
  if (process.env.MOBILE) {
    await page.evaluate(() => {
      const original = Storage.prototype.setItem;
      Storage.prototype.setItem = function (k, value) {
        if (k === "enab.orders")
          throw new DOMException("Test storage failure", "QuotaExceededError");
        return original.call(this, k, value);
      };
    });
  }
  await button("Tiếp tục").click();
  if (process.env.MOBILE) {
    await page
      .getByText(/Chưa thể lưu đơn hàng/)
      .first()
      .waitFor();
    await visit("/orders");
    await page.waitForFunction(
      () =>
        JSON.parse(localStorage.getItem("enab.orders") || "[]").length === 1,
    );
    assert.equal(
      await page.evaluate(() =>
        Object.keys(localStorage).some((k) =>
          k.startsWith("enab.pending-redemption."),
        ),
      ),
      false,
    );
    console.log("PASS voucher order recovery after simulated quota failure");
  } else
    await page.getByRole("heading", { name: "Đặt hàng thành công!" }).waitFor();
  const order = await page.evaluate(
    () => JSON.parse(localStorage.getItem("enab.orders"))[0],
  );
  assert.equal(order.discount, 30000);
  assert.equal(order.total, 513000);
  assert.equal(order.policySnapshot.length, 7);
  const terms = order.policySnapshot.find((p) => p.key === "terms");
  assert.ok(
    (await request("/policies/acceptances")).some(
      (a) => a.policy_version_id === terms.ref && Date.parse(a.accepted_at),
    ),
  );
  const used = (await request("/preferences/vouchers")).find(
    (v) => v.code === code,
  );
  assert.equal(used.status, "used");
  assert.equal(used.order_id, order.id);
  console.log(
    "PASS BUY-09.04 and BUY-14.05 wallet, cart change, cap, refusal, keyboard consent and timestamp",
  );
  const next = await request("/policies/drafts", "policy-owner", {
    policyKey: "terms",
    title: "Điều khoản sử dụng",
    body: terms.body + " Phiên bản " + code,
    version: code,
    owner: "Test",
    effectiveAt: new Date(Date.now() - 500).toISOString(),
  });
  await request("/policies/" + next.id + "/approve", "policy-owner", {});
  await visit("/policies");
  assert.ok((await open("terms")).includes(code));
  await visit("/orders");
  await page.locator(".order-policies > summary").click();
  assert.ok(!(await open("terms")).includes(code));
  assert.ok((await open("returns")).includes("7 ngày"));
  assert.ok((await open("purchase")).includes("Tổng"));
  await open("protection");
  await check();
  for (const topic of ["return", "report", "dispute"]) {
    const link = page.locator('.order-policies a[href*="topic=' + topic + '"]');
    assert.equal(
      new URL(await link.getAttribute("href"), base).searchParams.get("order"),
      order.id,
    );
  }
  await page.locator('.order-policies a[href*="topic=dispute"]').click();
  await page.getByLabel(/Đơn hàng liên quan/).waitFor();
  assert.equal(
    await page.getByLabel(/Đơn hàng liên quan/).inputValue(),
    order.id,
  );
  assert.equal(
    await page.getByLabel("Chủ đề", { exact: true }).inputValue(),
    "Tranh chấp đơn hàng",
  );
  await page
    .getByLabel("Nội dung", { exact: true })
    .fill("Sample dispute " + code);
  await button("Gửi yêu cầu").click();
  const ticket = await page.locator(".communication-layout code").innerText();
  assert.equal(
    (await request("/tickets")).find((t) => t.id === ticket).context.id,
    order.id,
  );
  await visit("/product/1");
  await page
    .locator(".detail")
    .getByRole("button", { name: "Mua ngay", exact: true })
    .click();
  await page.getByLabel("Họ và tên").fill("Khách mẫu");
  await page.getByLabel("Số điện thoại").fill("0900000000");
  await page.getByLabel("Địa chỉ", { exact: true }).fill("Địa chỉ mẫu");
  await page.getByLabel("Tỉnh hoặc thành phố").fill("Hà Nội");
  await button("Xem lại đơn hàng").click();
  await button("Xác nhận đặt đơn thử").click();
  await gate.getByText(/Xem chính sách trước/).waitFor();
  assert.ok(await button("Tiếp tục").isDisabled());
  assert.deepEqual(errors, []);
  console.log(
    "PASS BUY-14.01,03,04,05 original order versions, dispute, changed terms require review",
  );
} finally {
  await browser.close();
  await db.end();
}
