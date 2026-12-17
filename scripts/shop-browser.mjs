import { chromium } from "playwright";
import assert from "node:assert/strict";
const api = process.env.DEMO_API_URL,
  base = process.env.APP_URL;
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, base])
  assert.ok(["127.0.0.1", "localhost"].includes(new URL(url).hostname));
async function get(path, body) {
  const r = await fetch(api + path, {
    method: body ? "POST" : "GET",
    headers: {
      "x-demo-role": body ? "reviewer" : "seller",
      "Content-Type": "application/json",
    },
    body: JSON.stringify(body),
  });
  assert.ok(r.ok, path + " " + r.status);
  return r.json();
}
const drafts = await get("/drafts"),
  orders = (await get("/shops/operations")).orders;
const prefix = drafts
  .find((d) => /^OPS-\d+-draft$/.test(d.data.sku))
  .data.sku.slice(0, -6);
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1280, height: 900 },
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("enab.demo-session", "seller"),
  );
  await page.goto(base + "/review", { waitUntil: "networkidle" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  const label = (name) => page.getByLabel(name, { exact: true });
  const panel = page.getByRole("region", { name: "Tổng quan gian hàng" });
  const decisions = await get("/submissions");
  const myDrafts = drafts.filter(
    (d) =>
      !decisions.some(
        (s) => s.draft_id === d.id && s.draft_revision === d.revision,
      ),
  );
  for (const days of [7, 30]) {
    await panel.getByLabel("Kỳ báo cáo").selectOption(String(days));
    for (const [key, n] of Object.entries({
      "Đơn chờ": days === 7 ? 2 : 3,
      "Quá hạn": days === 7 ? 1 : 2,
      "Lịch sử đơn": days === 7 ? 3 : 4,
      "Bản nháp": myDrafts.filter(
        (d) => Date.parse(d.updated_at) >= Date.now() - days * 86400000,
      ).length,
    })) {
      await panel
        .getByRole("button", { name: key + " · " + n, exact: true })
        .click();
      assert.equal(await panel.getByRole("listitem").count(), n);
      assert.match(
        await panel.getByRole("heading", { level: 3 }).innerText(),
        new RegExp(days + " ngày"),
      );
    }
  }
  const inv = page.locator("[data-inventory]");
  for (const key of ["pending", "fix", "live", "off", "draft"]) {
    await label("Tìm theo tên hoặc SKU").fill(
      "  " + prefix.toLowerCase() + "-" + key + "  ",
    );
    await label("Trạng thái sản phẩm").selectOption(key);
    assert.equal(await inv.locator("article").count(), 1);
    assert.equal(await inv.locator("h3").innerText(), prefix + " " + key);
    await label("Tìm theo tên hoặc SKU").fill(prefix + " " + key);
    assert.equal(await inv.locator("article").count(), 1);
  }
  await label("Tìm theo tên hoặc SKU").fill("missing-0000");
  assert.equal(await inv.locator("article").count(), 0);
  const shop = page.locator("#review-shop"),
    name = "Mây thử " + Date.now();
  await label("Tên gian hàng").fill(name);
  await shop.getByLabel("Giới thiệu").fill("Gian hàng đối chiếu");
  for (const field of [
    "Chính sách vận chuyển",
    "Chính sách đổi trả",
    "Thông tin liên hệ",
  ])
    await shop.getByLabel(field).selectOption({ index: 1 });
  const jpg = "apps/web/public/tote.jpg";
  await shop.getByLabel("Logo gian hàng").setInputFiles(jpg);
  await button("Xóa logo").waitFor();
  await shop.getByLabel("Ảnh bìa gian hàng").setInputFiles(jpg);
  await button("Xóa ảnh bìa").waitFor();
  const details = page.locator("[data-shop-details]");
  const read = () =>
    details.evaluate((el) => [
      el.textContent,
      ...Array.from(el.querySelectorAll("img"), (img) => img.src),
    ]);
  const snapshot = await read();
  assert.equal(snapshot.length, 3);
  for (const [mode, width] of [
    ["Máy tính", 1024],
    ["Di động", 390],
  ]) {
    await shop.getByRole("button", { name: mode, exact: true }).click();
    assert.equal(
      await page
        .locator("[data-shop-preview]")
        .evaluate((el) => el.offsetWidth),
      width,
    );
    assert.deepEqual(await read(), snapshot);
  }
  await button("Lưu hồ sơ gian hàng").click();
  await button("Gửi hồ sơ gian hàng để duyệt").click();
  await shop.getByText("Đang chờ duyệt", { exact: true }).waitFor();
  assert.notEqual((await get("/shops/demo-seller/profile")).name, name);
  await get("/shops/demo-seller/profile/decision", { revision:(await get("/shops/profile")).pending_revision,action: "approved" });
  assert.deepEqual((await get("/shops/operations")).orders, orders);
  await page.goto(base + "/store?shop=" + encodeURIComponent(name), {
    waitUntil: "networkidle",
  });
  for (const width of [390, 1280]) {
    await page.setViewportSize({ width, height: 844 });
    assert.deepEqual(await read(), snapshot);
    assert.ok(
      await details
        .locator("img")
        .evaluateAll((images) => images.every((i) => i.naturalWidth > 0)),
    );
  }
  await page.goto(base + "/review", { waitUntil: "networkidle" });
  await button("Tạo bản nháp sản phẩm trên máy chủ").click();
  await label("Tên sản phẩm").fill("    ");
  await button("Tiếp theo · Ảnh sản phẩm").click();
  await page.getByText("Nhập tên, danh mục và mô tả sản phẩm.").waitFor();
  await label("Tên sản phẩm").fill(name);
  await label("Mô tả").fill("Mẫu");
  await label("Danh mục").selectOption("Thủ công");
  await label("Nguồn gốc sản phẩm").fill("Hà Nội");
  await button("Tiếp theo · Ảnh sản phẩm").click();
  const upload = page.getByLabel(/Ảnh chính \(JPG/);
  await upload.setInputFiles({
    name: "broken.png",
    mimeType: "image/png",
    buffer: Buffer.from("bad"),
  });
  await page.getByText("Chưa tải được ảnh. Vui lòng thử lại.").waitFor();
  await upload.setInputFiles({
    name: "huge.png",
    mimeType: "image/png",
    buffer: Buffer.alloc(2000001),
  });
  await page.getByText("Chọn ảnh JPG, PNG hoặc WebP tối đa 2 MB.").waitFor();
  for (const format of ["jpeg", "png", "webp"]) {
    const data = await page.evaluate(
      (type) =>
        document
          .createElement("canvas")
          .toDataURL("image/" + type)
          .split(",")[1],
      format,
    );
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/product-images") && r.request().method() === "POST",
    );
    await upload.setInputFiles({
      name: "image." + format,
      mimeType: "image/" + format,
      buffer: Buffer.from(data, "base64"),
    });
    assert.ok((await response).ok());
  }
  await label("Mô tả ảnh").fill("Ảnh thử");
  await button("Tiếp theo · Giá và tồn kho").click();
  await label("SKU").fill("M-" + Date.now());
  await label("Giá bán").fill("1000");
  await label("Tồn kho").fill("0");
  await label("Khả năng làm theo đơn").fill("9");
  await button("Tiếp theo · Rà soát").click();
  await page
    .locator("#draft-step-4")
    .getByText(/Có sẵn 0 · Làm theo đơn 9/)
    .waitFor();
  const res = page.waitForResponse(
    (r) => r.url().endsWith("/submit") && r.request().method() === "POST",
  );
  await button("Gửi phiên bản đã lưu để duyệt").click();
  await page.getByRole("button",{name:"Xác nhận gửi duyệt",exact:true}).click();
  const response = await res;
  assert.ok(response.ok());
  assert.equal((await response.json()).snapshot.origin, "Hà Nội");
  assert.deepEqual(errors, []);
  console.log(
    "Dashboard periods, inventory filters, approved preview parity, image retries and four product steps passed.",
  );
} finally {
  await browser.close();
}
