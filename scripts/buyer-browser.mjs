import { chromium } from "playwright";
import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
const base = process.env.APP_URL || "http://127.0.0.1:3000",
  api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
if (
  process.env.ENAB_DISPOSABLE !== "1" ||
  [api, base].some(
    (url) => !["localhost", "127.0.0.1"].includes(new URL(url).hostname),
  )
)
  throw Error("Use a disposable demo");
const code = randomUUID().slice(0, 8);
const request = async (path, role = "buyer", method = "GET", body) => {
  const r = await fetch(api + path, {
    method,
    headers: { "x-demo-role": role, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  assert.ok(r.ok, path + " " + r.status);
  return r.json();
};
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const errors = [];
const order = {
  id: "EN-" + code.toUpperCase(),
  items: [{ shop: "Nhà Mây", id: "1", name: "Mẫu", price: 50000, quantity: 1 }],
  total: 50000,
  createdAt: new Date().toISOString(),
};
async function page(role) {
  const p = await browser.newPage({
    viewport: process.env.MOBILE
      ? { width: 390, height: 844 }
      : { width: 1280, height: 880 },
  });
  p.setDefaultTimeout(8000);
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.addInitScript(
    ({ role, order }) => {
      sessionStorage.setItem("enab.demo-session", role);
      if (role === "buyer")
        localStorage.setItem("enab.orders", JSON.stringify([order]));
    },
    { role, order },
  );
  return p;
}
const visit = (p, url) =>
  p.goto(base + url, { waitUntil: "networkidle", timeout: 45000 });
const button = (p, name) => p.getByRole("button", { name, exact: true });
const checkWidth = async (p) =>
  assert.ok(
    await p.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 2,
    ),
    "Page overflows " + p.url(),
  );
const buyer = await page("buyer"),
  seller = await page("seller"),
  reviewer = await page("reviewer");
try {
  await visit(buyer, "/help");
  const query = buyer.locator("#pt-help-query");
  await query.fill("theo doi don hang");
  await buyer.getByText("Tôi theo dõi đơn hàng ở đâu?").click();
  await buyer.getByText(/Vào Tài khoản và chọn Đơn hàng/).waitFor();
  await query.fill("");
  await buyer
    .locator(".pt-help-hero select")
    .selectOption({ label: "Gian hàng" });
  assert.equal(
    await buyer.getByText("Tôi theo dõi đơn hàng ở đâu?").count(),
    0,
  );
  await buyer.getByText("Tôi liên hệ gian hàng như thế nào?").waitFor();
  await query.fill("zzzz-no-result");
  await buyer.getByText(/Không tìm thấy câu hỏi/).waitFor();
  await button(buyer, "Xóa bộ lọc").click();
  assert.equal(await query.inputValue(), "");
  assert.equal(await buyer.locator(".pt-help-hero select").inputValue(), "");
  const guide = buyer
    .locator("details")
    .filter({ hasText: "Cách yêu cầu hỗ trợ cho đơn hàng" });
  await guide.locator("summary").click();
  assert.equal(await guide.locator("li").count(), 3);
  await guide.getByText(/Cập nhật.*2026/).waitFor();
  await checkWidth(buyer);
  await guide.getByText("Xem đơn hàng").click();
  await buyer.locator("article.ck-order").waitFor();
  await visit(buyer, "/help");
  await guide.locator("summary").click();
  await guide.getByText("Liên hệ hỗ trợ").click();
  await buyer.getByLabel("Chủ đề").waitFor();
  await visit(buyer, "/help");
  await query.fill("zzzzz");
  await buyer.getByText("Liên hệ hỗ trợ", { exact: true }).click();
  await buyer.getByLabel("Chủ đề").waitFor();
  console.log(
    "PASS BUY-13.01–03 search, topic, clear, support handoff, guide and both links",
  );
  await visit(buyer, "/product/1");
  await buyer.locator('a[href*="/messages?shop="]').first().click();
  const compose = buyer.locator("#conversation-message");
  await compose.fill("   ");
  assert.ok(await button(buyer, "Gửi tin nhắn").isDisabled());
  const text = "Tin " + code;
  await compose.fill(text);
  await buyer.route("**/conversations/*/messages", async (route) => {
    if (route.request().method() !== "POST") return route.continue();
    await route.fetch();
    await route.abort("failed");
    await buyer.unroute("**/conversations/*/messages");
  });
  await button(buyer, "Gửi tin nhắn").click();
  await button(buyer, "Thử gửi lại").click();
  await buyer
    .locator(".communication-messages p")
    .filter({ hasText: text })
    .waitFor();
  const thread = (await request("/conversations")).find(
    (t) => t.shop_id === "demo-seller",
  );
  const path = "/conversations/" + thread.id + "/messages";
  const sent = (await request(path)).filter((m) => m.body === text);
  assert.equal(sent.length, 1);
  assert.deepEqual(sent[0].context, { type: "product", id: "1" });
  await visit(buyer, "/orders");
  await button(buyer, "Nhắn tin Nhà Mây").click();
  await compose.fill("Order " + code);
  await button(buyer, "Gửi tin nhắn").click();
  await buyer
    .locator(".communication-messages p")
    .filter({ hasText: order.id })
    .waitFor();
  assert.equal((await request(path)).at(-1).context.id, order.id);
  await request(path, "seller", "POST", {
    id: randomUUID(),
    body: "Reply " + code,
  });
  await request("/conversations", "buyer", "POST", { shopId: "Other " + code });
  await visit(buyer, "/messages?tab=notifications");
  await buyer
    .getByRole("button", { name: /Bạn có tin nhắn mới/ })
    .first()
    .click();
  await buyer
    .locator(".communication-messages p")
    .filter({ hasText: "Reply " + code })
    .waitFor();
  assert.ok(buyer.url().endsWith("thread=" + thread.id));
  await checkWidth(buyer);
  console.log(
    "PASS BUY-11.01–02 product and order, lost response retry and exact notification",
  );
  await visit(buyer, "/orders");
  await button(buyer, "Yêu cầu hỗ trợ").click();
  assert.equal(
    await buyer.getByLabel(/Đơn hàng liên quan/).inputValue(),
    order.id,
  );
  const topic = "Hỗ trợ " + code;
  await buyer.getByLabel("Chủ đề").fill(topic);
  await buyer.getByLabel("Nội dung", { exact: true }).fill("Question " + code);
  await buyer
    .getByLabel(/Tệp đính/)
    .setInputFiles({
      name: "mau.pdf",
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\nTest"),
    });
  await button(buyer, "Gửi yêu cầu").click();
  await button(buyer, "mau.pdf").waitFor();
  const receipt = buyer.locator(".communication-layout code");
  const id = await receipt.innerText();
  assert.ok(
    Date.parse(
      await buyer
        .locator(".communication-layout time")
        .first()
        .getAttribute("datetime"),
    ),
  );
  assert.equal(
    (await request("/tickets")).find((t) => t.id === id).context.id,
    order.id,
  );
  await checkWidth(buyer);
  await visit(reviewer, "/messages?tab=notifications");
  await reviewer
    .getByRole("button", { name: /Có yêu cầu hỗ trợ mới/ })
    .first()
    .click();
  await reviewer.getByText("Chi tiết yêu cầu").waitFor();
  assert.ok(reviewer.url().endsWith("ticket=" + id));
  for (const status of ["in_progress", "waiting_customer", "resolved"]) {
    const [updated] = await Promise.all([
      reviewer.waitForResponse(
        (r) =>
          r.url().endsWith("/tickets/" + id) &&
          r.request().method() === "PATCH",
      ),
      reviewer
        .getByRole("combobox", { name: "Trạng thái" })
        .selectOption(status),
    ]);
    assert.ok(updated.ok());
    await reviewer.waitForFunction(
      (status) =>
        document.querySelector(".communication-layout select")?.value ===
        status,
      status,
    );
  }
  await reviewer.locator("#ticket-reply").fill("Done " + code);
  await button(reviewer, "Gửi phản hồi").click();
  await reviewer
    .locator(".communication-messages p")
    .filter({ hasText: "Done " + code })
    .waitFor();
  await visit(buyer, "/messages?tab=notifications");
  await buyer
    .getByRole("button", { name: /Yêu cầu hỗ trợ có phản hồi mới/ })
    .first()
    .click();
  await buyer
    .locator(".communication-messages p")
    .filter({ hasText: "Done " + code })
    .waitFor();
  assert.equal(await receipt.innerText(), id);
  await buyer.getByText("Lịch sử trạng thái").click();
  assert.equal(
    await buyer.locator(".communication-layout details time").count(),
    4,
  );
  await visit(seller, "/support?ticket=" + id);
  await seller.getByText("Không thể xem phiếu này.").waitFor();
  assert.equal(await seller.getByText(topic).count(), 0);
  console.log(
    "PASS BUY-11.03, BUY-13.04–05 order, file, receipt, progress, replies and isolation",
  );
  await request("/preferences/favorites", "buyer", "PUT", {
    id: "1",
    selected: false,
  });
  await visit(buyer, "/products");
  const card = buyer.locator('article.tile:has(a[href="/product/1"]) .heart');
  await card.click();
  await buyer
    .locator('article.tile:has(a[href="/product/1"]) .heart[aria-pressed=true]')
    .waitFor();
  await visit(buyer, "/product/1");
  const heart = buyer.locator(".heart").first();
  assert.equal(await heart.getAttribute("aria-pressed"), "true");
  await heart.click();
  await buyer.locator(".heart[aria-pressed=false]").first().waitFor();
  await visit(buyer, "/saved");
  await buyer.locator('a[href="/product/1"]').waitFor({ state: "detached" });
  const draft = await request("/drafts", "seller", "POST", {
    name: "Paused " + code,
    category: "Thủ công",
    description: "Mẫu",
    image: "/tote.jpg",
    alt: "Túi",
    sku: "BAG-" + code,
    price: 1000,
    stock: 2,
  });
  const sub = await request(
    "/drafts/" + draft.id + "/submit",
    "seller",
    "POST",
    { revision: draft.revision },
  );
  await request("/submissions/" + sub.id + "/decision", "reviewer", "POST", {
    action: "approved",
  });
  await visit(buyer, "/product/" + draft.id);
  await heart.click();
  await buyer.locator(".heart[aria-pressed=true]").first().waitFor();
  await visit(buyer, "/saved");
  await buyer.getByText("Paused " + code, { exact: true }).waitFor();
  await request("/products/" + draft.id + "/availability", "seller", "PATCH", {
    active: false,
  });
  await visit(buyer, "/saved");
  await buyer.getByText("Đã ngừng bán hoặc tạm ẩn").first().waitFor();
  await buyer
    .locator("article")
    .filter({ hasText: draft.id })
    .getByRole("button", { name: "Bỏ khỏi yêu thích" })
    .click();
  await buyer
    .locator("article")
    .filter({ hasText: draft.id })
    .waitFor({ state: "detached" });
  console.log(
    "PASS BUY-09.01 card and detail sync, paused listing and removal",
  );
  await request("/preferences/follows", "buyer", "PUT", {
    id: "demo-seller",
    selected: false,
  });
  const count = (await request("/preferences/followers/demo-seller")).count;
  await visit(buyer, "/store?shop=" + encodeURIComponent("Nhà Mây"));
  await button(buyer, "Theo dõi").click();
  await buyer
    .getByText(count + 1 + " người theo dõi", { exact: true })
    .waitFor();
  await buyer.reload({ waitUntil: "networkidle" });
  await button(buyer, "Đang theo dõi").click();
  await buyer.getByText(count + " người theo dõi", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log("PASS BUY-09.02 follow, reload, unfollow and count");
} finally {
  await browser.close();
}
