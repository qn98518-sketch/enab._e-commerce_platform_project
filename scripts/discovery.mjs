import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const base = process.env.APP_URL || "http://127.0.0.1:3000",
  errors = [];
try {
  const ctx = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1440, height: 950 },
  });
  const p = await ctx.newPage();
  p.setDefaultTimeout(10000);
  p.on("pageerror", (e) => errors.push(e.message));
  const visit = async (url) => {
    await p.goto(base + url, { timeout: 30000 });
    await p.waitForSelector('html[style*="font-size"]', { state: "attached" });
    await p.evaluate(() => document.fonts.ready);
  };
  await visit("/");
  for (const [selector, target] of [
    ["#impact a", "/impact"],
    ["#business a:first-child", "/business?view=catalog"],
    ["#business a:last-child", "/business?view=new"],
  ]) {
    await p.locator(selector).click();
    await p.waitForURL(base + target);
    await p.locator("main h1").first().waitFor();
    await p.goBack();
    await p.locator("#business").waitFor();
  }
  await visit("/categories");
  await p.locator(".ds-input").fill("tai nghe");
  await p.locator(".ds-branches a").first().click();
  await p.locator(".ds-hero .cta").click();
  await p.locator(".listing .tile").first().waitFor();
  assert.match(p.url(), /categoryId=C04-03-01/);
  const brand = p.locator("aside select").first();
  await brand.selectOption({ index: 1 });
  assert.ok(new URL(p.url()).searchParams.has("brand"));
  await p.locator(".listing .pLink").first().click();
  await p.locator(".choices").waitFor();
  await visit("/account?view=viewed");
  await p.locator('main a[href*="/product/"]').first().waitFor();
  await visit("/offers");
  await p.getByRole("button", { name: "Lưu mã ENAB10" }).click();
  await p.locator('.ds-offer a[href*="vouchers"]').click();
  await p
    .getByText(/ENAB10/)
    .first()
    .waitFor();
  await visit("/trust");
  await p.locator("main a[href*=verification]").first().click();
  await p.locator("main textarea").first().waitFor();
  console.log(
    "Homepage links, category search, live facets, viewed history, offer and report passed",
  );
  for (const path of [
    "/",
    "/categories",
    "/category?categoryId=C04",
    "/products?categoryId=C04-03-01",
    "/inclusive",
    "/stories",
    "/trust",
    "/impact",
    "/offers",
    "/store?shop=Nhà+Mây&tab=about",
    "/product/32",
    "/collections",
    "/account",
    "/seller",
    "/admin",
  ]) {
    await visit(path);
    const axe = await new AxeBuilder({ page: p })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
      .analyze();
    for (const v of axe.violations)
      errors.push([path, v.id, v.nodes[0].target, v.nodes[0].failureSummary]);
    console.log(
      path,
      axe.violations.map((v) => v.id),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
