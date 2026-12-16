const { chromium } = require("playwright");
const assert = require("node:assert/strict");
const sample = require("../apps/web/features/catalog/data/catalog.json");
const base = process.env.APP_URL || "http://127.0.0.1:3000";

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
    args: ["--no-sandbox", "--disable-dev-shm-usage"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(12000);
    await page.addInitScript(
      (fixtures) => {
        localStorage.setItem("enab.published", JSON.stringify(fixtures));
      },
      [
        {
          ...sample[0],
          id: "active-descendant",
          categoryId: "C04-03-01",
          name: "CategoryQA active",
        },
        {
          ...sample[0],
          id: "inactive-descendant",
          categoryId: "C04-07-01",
          name: "CategoryQA inactive",
        },
        {
          ...sample[0],
          id: "invalid-descendant",
          categoryId: "C04-03-01-404",
          name: "CategoryQA invalid",
        },
        {
          ...sample[0],
          id: "other-branch",
          categoryId: "C03-01-01",
          name: "CategoryQA outside",
        },
      ],
    );
    const visit = async (path) => {
      await page.goto(base + path, { timeout: 45000 });
      await page.waitForSelector('html[style*="font-size"]', {
        state: "attached",
      });
      await page.evaluate(() => document.fonts.ready);
    };
    await visit("/products?categoryId=C04&q=CategoryQA");
    await page
      .getByRole("link", { name: "CategoryQA active", exact: true })
      .waitFor();
    assert.equal(await page.locator(".tile").count(), 1);

    await visit("/categories");
    await page.getByRole("searchbox", { name: "Tìm danh mục" }).fill("đĩa mềm");
    await page.getByText("0 danh mục phù hợp").waitFor();
    await visit("/category?categoryId=C04-07-01");
    await page
      .getByRole("heading", { name: "Danh mục không khả dụng" })
      .waitFor();
    assert.equal(await page.locator(".tile").count(), 0);

    await visit("/category?categoryId=C04");
    const child = page
      .getByRole("navigation", { name: "Danh mục liên quan" })
      .getByRole("link", { name: "Thiết bị âm thanh", exact: true });
    await child.waitFor();
    assert.equal(
      await page
        .getByRole("link", { name: "Thiết bị lưu trữ đời cũ", exact: true })
        .count(),
      0,
    );
    await page.evaluate(() => scrollTo({ top: 340, behavior: "instant" }));
    await child.evaluate((el) =>
      el.addEventListener(
        "click",
        () => {
          sessionStorage.setItem("categoryTestScrollY", String(window.scrollY));
        },
        { once: true },
      ),
    );
    await child.click();
    await page.waitForURL("**/category?categoryId=C04-03");
    const expectedScroll = await page.evaluate(() =>
      Number(sessionStorage.getItem("categoryTestScrollY")),
    );
    assert.ok(expectedScroll > 0);
    await page.goBack();
    await page.waitForURL("**/category?categoryId=C04");
    await page
      .getByRole("heading", { name: "Công nghệ & Điện tử", exact: true })
      .waitFor();
    await page.waitForFunction(
      (y) => Math.abs(window.scrollY - y) <= 1,
      expectedScroll,
    );
    console.log("Restored parent scroll", expectedScroll);

    await child.click();
    await page
      .getByRole("navigation", { name: "Danh mục liên quan" })
      .getByRole("link", { name: "Tai nghe", exact: true })
      .click();
    await page.waitForURL("**/category?categoryId=C04-03-01");
    const path = page.getByRole("navigation", { name: "Đường dẫn" });
    assert.deepEqual(await path.locator("a").allTextContents(), [
      "Trang chủ",
      "Danh mục",
      "Công nghệ & Điện tử",
      "Thiết bị âm thanh",
    ]);
    assert.equal(
      await path.locator('[aria-current="page"]').textContent(),
      "Tai nghe",
    );
    const evidence = await browser.newPage({
      viewport: { width: 1440, height: 950 },
      reducedMotion: "reduce",
    });
    await evidence.goto(base + "/category?categoryId=C04-03-01");
    await evidence.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
    await evidence.evaluate(() => document.fonts.ready);
    if (process.env.EVIDENCE)
      await evidence.screenshot({
        path: process.env.EVIDENCE + "/p0-category-breadcrumb.jpg",
        quality: 85,
      });
    await evidence.setViewportSize({ width: 390, height: 840 });
    assert.ok(
      await evidence
        .getByRole("navigation", { name: "Đường dẫn" })
        .evaluate((el) => el.scrollWidth <= el.clientWidth),
    );
    if (process.env.EVIDENCE)
      await evidence.screenshot({
        path: process.env.EVIDENCE + "/p0-category-mobile.jpg",
        quality: 85,
      });
    console.log(
      "PASS active taxonomy, inactive subtree, strict descendant selection, hierarchy and Back",
    );
  } finally {
    await browser.close();
  }
})().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
