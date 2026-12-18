import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const errors = [];
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  const byName = (name) => page.getByRole("button", { name, exact: true });
  const visit = async (path) => {
    await page.goto(base + path, { timeout: 60000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
  };
  async function shot(name) {
    await page.locator("main h1").first().waitFor();
    assert.equal(await page.locator(".biz-header .shopnav").count(), 1);
    assert.equal(await page.locator(".topbar").count(), 1);
    assert.equal(await page.locator(".bottomnav").count(), 0);
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.querySelectorAll("main img")].map((i) => i.decode()),
      );
    });
    await page.evaluate(() => {
      document.activeElement?.blur();
      window.scrollTo(0, 0);
    });
    for (const width of [1440, 390, 320, 768]) {
      await page.setViewportSize({
        width,
        height: width === 1440 ? 1050 : 900,
      });
      for (const zoom of [100, 200]) {
        await page.evaluate(
          (zoom) => (document.documentElement.style.fontSize = zoom + "%"),
          zoom,
        );
        const delta = await page.evaluate(
          () => document.documentElement.scrollWidth - innerWidth,
        );
        if (delta > 1) errors.push([name, width, zoom, delta]);
        if (zoom === 100 && [1440, 390].includes(width)) {
          await page.waitForTimeout(140);
          await page.screenshot({
            path:
              "screenshots/" + name + (width === 390 ? "-390" : "") + ".png",
            animations: "disabled",
            fullPage: ![
              "business-catalog",
              "business-profile",
              "business-suppliers",
            ].includes(name),
          });
        }
      }
    }
    await page.setViewportSize({ width: 1440, height: 1050 });
    await page.evaluate(
      () => (document.documentElement.style.fontSize = "100%"),
    );
    console.log(name, page.url());
    if (
      process.env.A11Y === "1" ||
      process.env.A11Y?.split(",").includes(name)
    ) {
      const axe = await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
        .analyze();
      for (const v of axe.violations)
        errors.push([name, v.id, v.nodes[0].target, v.nodes[0].failureSummary]);
    }
  }
  await visit("/business");
  for (const width of [1440, 390, 320]) {
    await page.setViewportSize({ width, height: 900 });
    assert.ok(
      await page
        .locator('.eco [aria-current="page"][href="/business"]')
        .isVisible(),
    );
    await byName("Trợ năng").click();
    await page.locator("dialog[open] .preferences").waitFor();
    await page.keyboard.press("Escape");
    await byName(width > 1023 ? "Danh mục B2B" : "Mở menu").click();
    await page.locator("dialog[open] .menuLinks").waitFor();
    if (width !== 320) {
      await page.screenshot({
        path:
          "screenshots/business-menu" + (width === 390 ? "-390" : "") + ".png",
        animations: "disabled",
      });
    }
    await page.keyboard.press("Escape");
    await page.locator('.eco a[href="/"]').click();
    await page.locator(".campaign").waitFor();
    assert.equal(await page.locator(".biz-header").count(), 0);
    assert.equal(await page.locator(".topbar").count(), 1);
    await page.goBack();
    await page.locator(".biz-hero").waitFor();
  }
  await shot("business");
  // Sign into the demo before creating a private RFQ. Switching identities later clears it.
  await visit("/seller");
  await byName("Mở tài khoản mẫu Nhà Mây").click();
  await page.locator(".seller-sidebar").waitFor();
  await visit("/business");
  await byName("Danh mục B2B").click();
  await page.locator('dialog a[href*="need=office"]').click();
  await page
    .locator(".biz-need-picker [aria-pressed=true]")
    .filter({ hasText: "Văn phòng phẩm" })
    .waitFor();
  await page.locator(".quick a[href*=new]").click();
  await page.locator(".rq-compose").waitFor();
  await visit("/business");
  await page.locator(".biz-hero a").first().click();
  await page.locator(".biz-needs a").nth(1).click();
  assert.equal(
    await page.locator(".biz-need-picker [aria-pressed=true]").innerText(),
    "Văn phòng phẩm",
  );
  assert.ok((await page.locator(".biz-item").count()) > 0);
  await page.locator(".biz-item .biz-photo").first().click();
  await shot("business-item");
  await page.locator(".biz-supply .pt-primary").click();
  assert.equal(
    await page.locator(".rq-compose select").inputValue(),
    "biz-paper",
  );
  await visit("/business");
  await page.locator(".biz-need-picker button").nth(2).click();
  assert.ok((await page.locator(".biz-item").count()) < 5);
  await page.locator("#biz-faq summary").first().click();
  assert.ok(await page.locator("#biz-faq details[open] p").first().isVisible());
  await page.locator("#biz-solutions a").first().click();
  assert.match(
    await page.locator(".rq-compose textarea").inputValue(),
    /số lượng lớn/,
  );
  await visit("/business");
  await page.locator("#query").fill("so tay");
  await page.locator("#query").press("Enter");
  await page.locator(".biz-item").first().waitFor();
  await visit("/business");
  await page.getByText("Tất cả sản phẩm", { exact: true }).click();
  await shot("business-catalog");
  await page.locator(".biz-filters select").selectOption({ label: "Thủ công" });
  await page.locator("#query").fill("no-such-product");
  await byName("Xóa bộ lọc").click();
  await page.locator(".biz-header .shopnav").getByText("Nhà cung cấp").click();
  await shot("business-suppliers");
  await page.locator("#query").fill("nha may");
  await page.locator(".biz-filters input[type=checkbox]").check();
  assert.equal(await page.locator(".biz-company").count(), 1);
  await page.locator(".biz-company h3 a").click();
  await shot("business-profile");
  await page.locator(".biz-profile .pt-outline").click();
  await page
    .locator(".pt-chat-product")
    .getByText("Túi vải canvas", { exact: true })
    .waitFor();
  await page.locator(".pt-chat-product button").click();
  await page.locator(".biz-supply h1").waitFor();
  await page.goBack();
  await page.waitForSelector(".pt-chat-product");
  await page.goBack();
  await page.waitForSelector(".biz-profile");
  await page.locator('.biz-item .pt-button[href*="product=1"]').first().click();
  const form = page.locator(".rq-compose form");
  assert.equal(await form.locator("select").inputValue(), "1");
  const date = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
  await form.locator("[type=number]").fill("0");
  await form.locator("[type=date]").fill(date);
  await form.locator('[placeholder="Ví dụ Hà Nội"]').fill("Hà Nội");
  await form
    .locator("textarea")
    .fill("Đóng gói riêng từng túi, kèm thiệp cảm ơn.");
  await byName("Kiểm tra yêu cầu").click();
  assert.equal(await form.evaluate((el) => el.checkValidity()), false);
  await form.locator("[type=number]").fill("120");
  await byName("Trợ năng").click();
  await page.locator("dialog[open] .preferences").waitFor();
  await page.keyboard.press("Escape");
  assert.equal(await form.locator("[type=number]").inputValue(), "120");
  await shot("business-rfq");
  await byName("Kiểm tra yêu cầu").click();
  await shot("business-review");
  await byName("Gửi yêu cầu báo giá").click();
  await page.waitForURL("**/*sent=1*");
  await shot("business-sent");
  const id = new URL(page.url()).searchParams.get("id");
  assert.ok(id);
  await visit("/seller");
  await page.locator(".seller-sidebar").waitFor();
  await byName("Yêu cầu báo giá").click();
  await page.getByText(id, { exact: false }).first().waitFor();
  await shot("business-inbox");
  await byName("Xác nhận khả năng cung ứng").click();
  await byName("Soạn báo giá").click();
  await page.locator("[name=unitPrice]").fill("215000");
  await page.locator("[name=delivery]").fill(date);
  await page
    .locator("[name=terms]")
    .fill("Giao tại Hà Nội, đã bao gồm phí vận chuyển và thiệp.");
  await shot("business-reply");
  await page.locator("details.rq-extra summary").click();
  await page.locator("[name=tierQuantity]").fill("200");
  await page.locator("[name=tierPrice]").fill("199000");
  await byName("Gửi báo giá").click();
  await page
    .locator(".biz-header .shopnav")
    .getByText("Yêu cầu của tôi")
    .click();
  await page.reload();
  await page
    .getByText(/25\.800\.000/)
    .first()
    .waitFor();
  await shot("business-quote");
  await page
    .getByText(/Từ 200 sản phẩm/)
    .first()
    .waitFor();
  await page.locator(".rq-detail .rq-extra summary").click();
  await page.locator("[name=stage]").selectOption("Chờ phê duyệt");
  await byName("Lưu phiếu mẫu").click();
  await page.reload();
  await page.locator(".rq-detail .rq-extra summary").click();
  assert.equal(
    await page.locator("[name=stage]").inputValue(),
    "Chờ phê duyệt",
  );
  await page.locator(".rq-detail .rq-extra summary").click();
  await page.locator(".rq-followup summary").click();
  await page.locator("[name=sample]").selectOption("Đã xem mẫu");
  await byName("Lưu theo dõi").click();
  await page
    .locator(".rq-followup [name=category]")
    .selectOption("Giao hàng / nghiệm thu");
  await page
    .locator("[name=details]")
    .fill("Cần xác nhận lại ngày giao lô thứ hai.");
  await byName("Lưu vấn đề").click();
  await page.reload();
  await page.locator(".rq-followup summary").click();
  assert.equal(await page.locator("[name=sample]").inputValue(), "Đã xem mẫu");
  assert.match(await page.locator("[name=details]").inputValue(), /lô thứ hai/);
  await shot("business-followup");
  await byName("Yêu cầu mới cho sản phẩm này").click();
  assert.equal(await page.locator(".rq-compose select").inputValue(), "1");
  assert.equal(
    await page.evaluate(() => localStorage.getItem("enab.orders")),
    null,
  );
  // Distinct suppliers share a display name to exercise stable IDs and a short last page.
  await page.evaluate(() => {
    const items = Array.from({ length: 16 }, (_, i) => ({
      id: "ba-fixture-" + i,
      name: "BA fixture " + i,
      shop: "Xưởng BA fixture",
      shopId: "ba-shop-" + i,
      category: i < 14 ? "Thủ công" : "Gia dụng",
      verified: i % 2 === 0,
      image: "/business/basket.webp",
      description: "Dữ liệu kiểm thử phân trang",
      price: 10000,
      stock: 5,
      sold: 0,
      rating: 0,
      made: false,
    }));
    localStorage.setItem("enab.published", JSON.stringify(items));
  });
  const cards = page.locator(".biz-item");
  const range = (text) => page.locator(".biz-pagination").getByText(text);
  const current = () =>
    page.locator(".biz-pages [aria-current=page]").textContent();
  await visit("/business?view=catalog&q=BA+fixture");
  await range("Hiển thị 1–12 trên 16 sản phẩm").waitFor();
  assert.equal(await cards.count(), 12);
  assert.equal(
    await page
      .locator(".biz-grid")
      .evaluate(
        (grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      ),
    4,
  );
  assert.equal(
    await page.locator(".biz-need-picker [aria-pressed=true]").textContent(),
    "Tất cả",
  );
  await byName("Trang sau").click();
  await range("Hiển thị 13–16 trên 16 sản phẩm").waitFor();
  assert.equal(await cards.count(), 4);
  await byName("Quà tặng").click();
  await range("Hiển thị 1–12 trên 14 sản phẩm").waitFor();
  assert.equal(await current(), "1");
  await byName("Quà tặng").click();
  assert.equal(
    await page.locator(".biz-need-picker [aria-pressed=true]").textContent(),
    "Quà tặng",
  );
  const industry = page.getByRole("combobox", { name: "Ngành hàng sản phẩm" });
  const verified = page.getByRole("checkbox", {
    name: "Gian hàng đã xác minh",
  });
  await industry.selectOption("Thủ công");
  await verified.check();
  await page.locator(".biz-count strong").getByText("7 sản phẩm").waitFor();
  assert.equal(await cards.count(), 7);
  assert.equal(await industry.inputValue(), "Thủ công");
  await industry.selectOption("Gia dụng");
  await page
    .getByRole("heading", { name: "Không tìm thấy sản phẩm phù hợp" })
    .waitFor();
  assert.ok(await verified.isChecked());
  assert.equal(
    await page.locator(".biz-need-picker [aria-pressed=true]").textContent(),
    "Quà tặng",
  );
  await byName("Xóa bộ lọc").click();
  assert.equal(await industry.inputValue(), "");
  assert.ok(!(await verified.isChecked()));

  await visit("/business?view=suppliers&q=BA+fixture");
  const supplierCards = page.locator(".biz-company");
  await range("Hiển thị 1–12 trên 16 nhà cung cấp").waitFor();
  assert.equal(await supplierCards.count(), 12);
  assert.equal(
    await page
      .locator(".biz-suppliers")
      .evaluate(
        (grid) => getComputedStyle(grid).gridTemplateColumns.split(" ").length,
      ),
    3,
  );
  await byName("Trang sau").click();
  await range("Hiển thị 13–16 trên 16 nhà cung cấp").waitFor();
  assert.equal(await supplierCards.count(), 4);
  await supplierCards.first().locator("h3 a").click();
  await page.waitForURL("**/*shopId=ba-shop-12");
  assert.equal(await cards.count(), 1);
  await page
    .getByRole("heading", { name: "BA fixture 12", exact: true })
    .waitFor();
  console.log("Browser, layout and enabled accessibility checks", errors);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
