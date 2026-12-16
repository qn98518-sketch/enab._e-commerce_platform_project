import { chromium } from "playwright";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const [sample] = JSON.parse(
  await readFile("apps/web/features/catalog/data/catalog.json", "utf8"),
);
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1000 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const visit = async (path) => {
    await page.goto(base + path, { timeout: 60000 });
    await page.waitForSelector('html[style*="font-size"]', {
      state: "attached",
    });
  };
  await visit("/");
  await page.locator('.ds-need a[href*="need=work-study"]').click();
  await page.waitForURL("**/products?need=work-study");
  const cards = page.locator(".tile .pLink");
  await cards.first().waitFor();
  assert.ok(await cards.getByText("Laptop văn phòng").count());
  assert.equal(await cards.getByText(/Tai nghe Bluetooth cao cấp/).count(), 0);

  await page.evaluate((product) => {
    const fixtures = Array.from({ length: 13 }, (_, i) => ({
      ...product,
      id: "need-qa-" + i,
      name: "NeedQA " + i,
      price: 1000 + i,
      needTags: i < 2 ? ["on-the-go"] : [],
    }));
    localStorage.setItem("enab.published", JSON.stringify(fixtures));
  }, sample);
  const prior = "/products?q=NeedQA&sort=asc&max=2000&page=2";
  await visit(prior);
  await cards.getByText("NeedQA 12", { exact: true }).waitFor();
  const picker = page.getByRole("navigation", { name: "Lọc theo nhu cầu" });
  await picker.getByRole("link", { name: "Mang theo khi di chuyển" }).click();
  await cards.getByText("NeedQA 0", { exact: true }).waitFor();
  assert.deepEqual(await cards.allTextContents(), ["NeedQA 0", "NeedQA 1"]);
  await picker.getByRole("link", { name: /Bỏ nhu cầu/ }).click();
  await page.waitForURL(base + prior);
  assert.deepEqual(await cards.allTextContents(), ["NeedQA 12"]);
  await page.evaluate(() => localStorage.removeItem("enab.published"));
  await visit("/products?categoryId=C04&need=work-study");
  await cards.first().waitFor();
  await page.evaluate(() => document.fonts.ready);
  if (process.env.EVIDENCE) {
    await page.screenshot({
      path: process.env.EVIDENCE + "/p1-needs.jpg",
      quality: 88,
    });
  }
  assert.deepEqual(errors, []);
  console.log(
    "Shopping by need passed with SKU tags, category scope, and restored search, sort, filters and page.",
  );
} finally {
  await browser.close();
}
