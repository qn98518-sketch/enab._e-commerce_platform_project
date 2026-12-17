import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const api = process.env.DEMO_API_URL,
  base = process.env.APP_URL;
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, base])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
let count = 0;
async function request(
  path,
  body,
  role = "seller",
  expected = body ? 201 : 200,
  method = body ? "POST" : "GET",
) {
  const res = await fetch(api + path, {
    method,
    headers: { "x-demo-role": role, "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  const raw = await res.text();
  assert.equal(res.status, expected, path + " " + raw.slice(0, 120));
  count++;
  return raw && JSON.parse(raw);
}
const key = randomUUID().slice(0, 8);
const product = {
  name: "Túi sen " + key,
  price: 27500,
  sku: "SEN-" + key,
  description: "Hàng mẫu",
  category: "Thủ công",
  alt: "Logo sen",
  image: "/tote.jpg",
  origin: "Huế",
  stock: 5,
  madeToOrderCapacity: 3,
};
let draft = await request("/drafts", product);
const path = "/drafts/" + draft.id;
const edit = async (data) =>
  (draft = await request(
    path,
    { revision: draft.revision, data: { ...draft.data, ...data } },
    "seller",
    200,
    "PATCH",
  ));
const submit = (code) =>
  request(path + "/submit", { revision: draft.revision }, "seller", code);
const decide = (s, action, reason = "", code) =>
  request(
    "/submissions/" + s.id + "/decision",
    { action, reason },
    "reviewer",
    code,
  );
const status = (status) =>
  request(
    "/shops/demo-seller/status",
    { status, reason: "Kiểm tra " + key },
    "reviewer",
  );
const availability = (active) =>
  request(
    "/products/" + draft.id + "/availability",
    { active },
    "seller",
    200,
    "PATCH",
  );
const publicItem = async () =>
  (await request("/products", undefined, "buyer")).find(
    (p) => p.id === draft.id,
  );
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const button = (p, name) => p.getByRole("button", { name, exact: true });
const open = async (role, route) => {
  const p = await browser.newPage();
  p.setDefaultTimeout(12000);
  await p.addInitScript(
    (role) => sessionStorage.setItem("enab.demo-session", role),
    role,
  );
  await p.goto(base + route, { waitUntil: "networkidle" });
  return p;
};
try {
  const seller = await open("seller", "/seller");
  await seller
    .getByRole("link", { name: "Mở bản nháp trên máy chủ và gửi duyệt" })
    .click();
  const card = seller.locator("[data-inventory] article", {
    hasText: product.sku,
  });
  await button(card, "Chỉnh sửa bản nháp").click();
  const steps = [
    "Thông tin sản phẩm",
    "Ảnh sản phẩm",
    "Giá và tồn kho",
    "Rà soát",
  ];
  for (const [index, step] of steps.entries()) {
    const field = seller.locator("#draft-step-" + (index + 1));
    await field.focus();
    const link = seller.getByRole("link", {
      name: "Yêu cầu hỗ trợ bản nháp này",
    });
    const params = new URL(await link.getAttribute("href"), base).searchParams;
    assert.equal(params.get("step"), step);
    assert.equal(params.get("draft"), draft.id);
    const context = {
      type: "draft",
      id: params.get("draft"),
      step: params.get("step"),
    };
    const ticket = await request("/tickets", {
      context,
      topic: "Hỗ trợ " + key,
      body: "Vướng ở bước " + step,
    });
    assert.deepEqual(ticket.context, context);
    await seller
      .locator("#edit-product")
      .getByText("Đã lưu trên máy chủ thử nghiệm", { exact: true })
      .waitFor();
    const row = (await request("/drafts")).find((x) => x.id === draft.id);
    assert.equal(row.editor_step, index + 1);
    assert.equal(row.revision, 1);
  }
  await request("/drafts", undefined, "reviewer", 403);
  await request(path, { revision: 1, data: product }, "reviewer", 403, "PATCH");
  await request(
    path + "/step",
    { step: 1, revision: 1 },
    "reviewer",
    403,
    "PATCH",
  );
  await request(
    path + "/step",
    { step: 5, revision: 1 },
    "seller",
    400,
    "PATCH",
  );
  await request(
    path + "/step",
    { step: 1, revision: 2 },
    "seller",
    409,
    "PATCH",
  );
  await request(path + "/origin-evidence", undefined, "reviewer", 403);
  await request(
    "/tickets",
    {
      context: { type: "draft", id: draft.id, step: steps[0] },
      topic: "test",
      body: "test",
    },
    "buyer",
    404,
  );
  await request(
    "/tickets",
    {
      context: { type: "draft", id: draft.id, step: " " },
      topic: "test",
      body: "test",
    },
    "seller",
    400,
  );
  const again = await open("seller", "/review");
  await button(
    again.locator("[data-inventory] article", { hasText: product.sku }),
    "Chỉnh sửa bản nháp",
  ).click();
  await again.getByText("Bước 4 · Rà soát").waitFor();
  assert.equal(
    await again.getByLabel("Giá bán", { exact: true }).inputValue(),
    "27500",
  );
  const send = "Gửi phiên bản đã lưu để duyệt";
  await button(again, send).click();
  const dialog = again.getByRole("dialog", { name: "Xem trước bản gửi duyệt" });
  const text = await dialog.innerText();
  for (const value of [
    product.name,
    product.description,
    product.sku,
    product.origin,
    product.alt,
    product.category,
    "27.500",
    "Có sẵn 5",
    "Làm theo đơn 3",
  ])
    assert.ok(text.includes(value), value);
  await dialog.getByRole("img", { name: product.alt }).waitFor();
  await button(dialog, "Quay lại chỉnh sửa").click();
  assert.ok(
    !(await request("/submissions")).some((s) => s.draft_id === draft.id),
  );
  await button(again, send).click();
  const sent = again.waitForResponse((r) => r.url().endsWith(path + "/submit"));
  await button(dialog, "Xác nhận gửi duyệt").click();
  const first = await (await sent).json();
  assert.equal(first.status, "pending");
  assert.equal((await submit()).id, first.id);
  assert.equal(await publicItem(), undefined);
  await decide(first, "needs_info", "", 400);
  await decide(first, "needs_info", "Sửa mô tả " + key);
  await again.reload({ waitUntil: "networkidle" });
  await again.getByText("Lý do: Sửa mô tả " + key, { exact: true }).waitFor();
  await again.getByLabel("Trạng thái sản phẩm").selectOption("fix");
  await again
    .locator("[data-inventory] article", { hasText: product.sku })
    .waitFor();
  await edit({ description: "Đã sửa" });
  const second = await submit();
  await status("suspended");
  await decide(second, "approved", "", 409);
  assert.equal(await publicItem(), undefined);
  await status("active");
  await decide(second, "approved");
  assert.equal((await publicItem()).description, "Đã sửa");
  const buyer = await open(
    "buyer",
    "/products?q=" + encodeURIComponent(product.name),
  );
  const result = buyer.locator(".tile", { hasText: product.name });
  await result.waitFor();
  const shop = await request("/shops/demo-seller/profile");
  for (const t of [product.sku, "27.500", shop.name])
    assert.ok((await result.innerText()).includes(t), t);
  await edit({
    name: "Phiên bản mới " + key,
    sku: "UPDATED-" + key,
    price: 34000,
  });
  await again.reload({ waitUntil: "networkidle" });
  await again.getByLabel("Trạng thái sản phẩm").selectOption("live");
  await again.getByLabel("Tìm theo tên hoặc SKU").fill(product.sku);
  await again
    .locator("[data-inventory] article", { hasText: product.name })
    .waitFor();
  assert.equal((await publicItem()).name, product.name);
  const change = await submit();
  assert.equal((await publicItem()).price, 27500);
  await decide(change, "rejected", "Từ chối " + key);
  assert.equal((await publicItem()).price, 27500);
  await again.reload({ waitUntil: "networkidle" });
  await again.getByText("Lý do: Từ chối " + key, { exact: true }).waitFor();
  await edit({ description: "Lần cuối" });
  const last = await submit();
  await decide(last, "approved");
  assert.equal((await publicItem()).price, 34000);
  await status("revoked");
  assert.equal(await publicItem(), undefined);
  await status("active");
  console.log(
    "PASS four steps, support access, recovery, preview, changes requested, rejection, search and approved versions",
  );
  async function checkout() {
    await buyer.goto(base + "/product/" + draft.id, {
      waitUntil: "networkidle",
    });
    await button(buyer.locator(".detail"), "Thêm vào giỏ").click();
    await buyer.goto(base + "/cart", { waitUntil: "networkidle" });
    await button(buyer, "Tiếp tục thanh toán").click();
    for (const [label, value] of [
      ["Họ và tên", "Khách mẫu"],
      ["Số điện thoại", "0900000000"],
      ["Địa chỉ", "Địa chỉ mẫu"],
      ["Tỉnh hoặc thành phố", "Hà Nội"],
    ])
      await buyer.getByLabel(label, { exact: true }).fill(value);
    await button(buyer, "Xem lại đơn hàng").click();
  }
  await checkout();
  await button(buyer, "Xác nhận đặt đơn thử").click();
  const gate = buyer.locator(".policy-gate");
  await gate.waitFor();
  for (const d of await gate.locator("details").all()) {
    await d.locator("summary").press("Enter");
    await d.locator(".policy-scroll").press("End");
    await d.getByText("Đã xem đến cuối").waitFor();
  }
  await button(gate, "Tiếp tục").click();
  await buyer.getByRole("heading", { name: "Đặt hàng thành công!" }).waitFor();
  const history = () =>
    buyer.evaluate(() => JSON.parse(localStorage.getItem("enab.orders")));
  const previous = await history();
  assert.equal(previous.length, 1);
  await checkout();
  await availability(false);
  assert.equal(await publicItem(), undefined);
  await button(buyer, "Xác nhận đặt đơn thử").click();
  await buyer
    .getByText(/Sản phẩm, giá hoặc số lượng đã thay đổi/)
    .first()
    .waitFor();
  assert.deepEqual(await history(), previous);
  await buyer.goto(base + "/orders", { waitUntil: "networkidle" });
  await buyer
    .getByText("Phiên bản mới " + key)
    .first()
    .waitFor();
  assert.equal(previous[0].items[0].shopId, "demo-seller");
  const profile = await request("/shops/profile");
  const changed = await request(
    "/shops/profile",
    {
      revision: profile.revision,
      data: { ...profile.draft, name: "Đổi tên " + key },
    },
    "seller",
    200,
    "PATCH",
  );
  await request("/shops/profile/submit", { revision: changed.revision });
  await request(
    "/shops/demo-seller/profile/decision",
    { revision: changed.revision, action: "approved" },
    "reviewer",
  );
  await buyer.getByRole("button", { name: "Nhắn tin " + shop.name }).click();
  await buyer.waitForURL(
    (url) => url.searchParams.get("shop") === "demo-seller",
  );
  await buyer.goto(base + "/product/1", { waitUntil: "networkidle" });
  await button(buyer.locator(".detail"), "Thêm vào giỏ").click();
  await buyer.goto(base + "/cart", { waitUntil: "networkidle" });
  assert.ok(await button(buyer, "Tiếp tục thanh toán").isDisabled());
  await button(buyer, "Xóa sản phẩm không còn bán").click();
  assert.ok(await button(buyer, "Tiếp tục thanh toán").isEnabled());
  console.log(
    "PASS mixed cart removal and stable order link across shop renames",
  );
  await availability(true);
  assert.equal((await publicItem()).price, 34000);
  console.log(
    "PASS stale checkout blocked and prior order remains visible.",
    count,
    "API checks",
  );
} finally {
  await status("active").finally(() => browser.close());
}
