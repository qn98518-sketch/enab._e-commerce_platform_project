import { chromium } from "playwright";
import assert from "node:assert/strict";
const base = process.env.APP_URL;
assert.equal(process.env.ENAB_DISPOSABLE, "1");
assert.ok(["localhost", "127.0.0.1"].includes(new URL(base).hostname));
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() =>
    sessionStorage.setItem("enab.demo-session", "seller"),
  );
  await page.goto(base + "/review");
  const intro = page
    .locator("section")
    .filter({
      has: page.getByRole("heading", { name: "Trước khi đăng ký bán" }),
    })
    .last();
  await intro.waitFor();
  for (const text of [
    "Cá nhân",
    "Người đại diện",
    "Tổ chức",
    "quản lý gian hàng",
    "chính sách",
  ])
    assert.ok((await intro.innerText()).includes(text));
  assert.equal(
    await intro.getByText("Hỗ trợ đăng ký bán").getAttribute("href"),
    "/support",
  );
  const form = page.locator("form", {
    has: page.getByText("Tạo bản nháp hồ sơ"),
  });
  const type = form.getByLabel("Loại người bán");
  assert.equal(await form.getByLabel("Mã tổ chức").count(), 0);
  await type.selectOption("representative");
  await form.getByLabel("Ủy quyền đến ngày").waitFor();
  assert.equal(await form.getByLabel("Mã tổ chức").count(), 0);
  await type.selectOption("organization");
  const name = "Tổ chức mẫu " + Date.now();
  await form.getByLabel("Tên người bán").fill(name);
  await form.getByLabel("Mã tổ chức").fill("ORG-TEST");
  await form.getByLabel("Người đại diện", { exact: true }).fill("Đại diện mẫu");
  await form.getByLabel("Phạm vi đại diện").selectOption("sell");
  await form.getByLabel("Ủy quyền đến ngày").fill("2099-01-01");
  await form.getByLabel("Đề nghị xét ưu tiên riêng").check();
  await form.getByText("Tạo bản nháp hồ sơ").click();
  const card = page.locator("article", {
    has: page.getByRole("heading", { name }),
  });
  await card.getByText(/Mã hồ sơ/).waitFor();
  await page.reload();
  assert.equal(await card.getByLabel("Mã tổ chức").inputValue(), "ORG-TEST");
  assert.ok(await card.getByLabel("Đề nghị xét ưu tiên riêng").isChecked());
  await page.getByText("Mô phỏng đồng thuận nhãn riêng").click();
  const click = async (name) => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/label-sample") && r.request().method() === "POST",
    );
    await page.getByRole("button", { name, exact: true }).click();
    assert.ok((await response).ok());
  };
  await page.getByLabel("Phiên bản").selectOption("v2");
  await click("Đồng ý");
  await click("Nộp tài liệu mới");
  const reviewer = await browser.newPage();
  await reviewer.addInitScript(() =>
    sessionStorage.setItem("enab.demo-session", "reviewer"),
  );
  await reviewer.goto(base + "/label-sample");
  await reviewer
    .getByRole("button", { name: "Duyệt mẫu", exact: true })
    .click({ timeout: 10000 });
  await page.getByText(/Nhãn đang hiện/).waitFor();
  await page.getByText("Chi tiết túi mẫu").click();
  const badge = page.locator("[data-sample-label]:visible");
  const input = page.getByLabel("Tìm sản phẩm", { exact: true });
  await input.fill("sản xuất mẫu");
  const only = page.getByLabel("Chỉ sản phẩm có nhãn");
  await only.check();
  assert.equal(await badge.count(), 2);
  await click("Rút đồng thuận");
  await page.getByText("Không có kết quả").waitFor();
  assert.equal(await badge.count(), 0);
  await only.uncheck();
  await page.getByText("Không có kết quả").waitFor();
  await input.fill("");
  await only.check();
  await page.getByText("Không có kết quả").waitFor();
  await only.uncheck();
  assert.equal(await badge.count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Mobile guidance, conditional forms, persisted organization draft, reviewer decision, label search, filter and details passed.",
  );
} finally {
  await browser.close();
}
