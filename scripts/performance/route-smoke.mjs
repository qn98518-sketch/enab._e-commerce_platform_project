// Exercise a production build on loopback with a deterministic public catalog.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "playwright";
const origin =
  "http://127.0.0.1:" + (Number(process.env.ADMIN_QA_PORT) || 3058);
const products = JSON.parse(
  readFileSync(
    new URL(
      "../../apps/web/features/catalog/data/catalog.json",
      import.meta.url,
    ),
  ),
);
const baseline = process.argv.includes("--baseline");
const extended = process.argv.includes("--extended");
const browser = await chromium.launch({ channel: "chrome", headless: true });
const errors = [];
async function openPage(width = 1280, reduce = false) {
  const page = await browser.newPage({
    viewport: { width, height: 850 },
    serviceWorkers: "block",
    reducedMotion: reduce ? "reduce" : "no-preference",
  });
  page.setDefaultTimeout(10000);
  page.on("pageerror", (e) => errors.push(e.message.slice(0, 120)));
  const calls = [];
  await page.route("**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.origin !== origin || r.method() !== "GET") return route.abort();
    if (!u.pathname.startsWith("/api/")) return route.continue();
    const path = u.pathname.replace(/^\/api\/(backend\/)?/, "/");
    calls.push(path);
    if (path === "/products" || path === "/cms/public")
      await new Promise((resolve) => setTimeout(resolve, 150));
    if (path === "/products") return route.fulfill({ json: products });
    if (path === "/cms/public")
      return route.fulfill({
        json: { items: [], managedKinds: [], at: new Date().toISOString() },
      });
    if (path.startsWith("/academy/public/"))
      return route.fulfill({
        json: { items: [], total: 0, categories: [], categoryCounts: {} },
      });
    if (path === "/community/public/board")
      return route.fulfill({
        json: {
          directory: [],
          posts: [],
          comments: [],
          more: false,
          lives: [],
        },
      });
    if (path === "/verification/public")
      return route.fulfill({
        json: {
          claims: [],
          shops: [],
          policy: null,
          serverTime: new Date().toISOString(),
        },
      });
    return route.fulfill({ json: [] });
  });
  await page.addInitScript(() => {
    window.metrics = { lcp: null, cls: 0 };
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        window.metrics.lcp = Math.round(e.startTime);
    }).observe({ type: "largest-contentful-paint", buffered: true });
    new PerformanceObserver((l) => {
      for (const e of l.getEntries())
        if (!e.hadRecentInput) window.metrics.cls += e.value;
    }).observe({ type: "layout-shift", buffered: true });
  });
  return { page, calls };
}
try {
  if (!process.argv.includes("--motion"))
    for (const path of extended
      ? [
          "/categories",
          "/category?categoryId=C04",
          "/saved",
          "/store?shopId=moc-studio",
          "/inclusive",
          "/inclusive/owned",
          "/inclusive/benefiting",
          "/stories/detail?id=weave",
          "/collections/detail",
          "/business?view=catalog",
          "/business?view=suppliers",
          "/academy?view=courses",
          "/community?view=groups",
          "/account?view=signup",
          "/profile",
          "/checkout",
          "/shared",
          "/orders",
          "/success",
          "/history",
          "/wallet",
          "/review",
          "/policy",
          "/policies/admin",
          "/help/admin",
          "/help?topic=verification",
          "/impact",
          "/contact",
          "/content/consent",
        ]
      : [
          "/",
          "/products",
          "/admin",
          "/account?view=signin",
          "/seller",
          "/messages",
          "/academy",
          "/community",
          "/business",
          "/help",
          "/support",
          "/cart",
          "/about",
          "/offers",
          "/trust",
          "/stores",
          "/stories",
          "/collections",
          "/product/1",
        ]) {
      const { page, calls } = await openPage(extended ? 390 : 1280);
      await page.goto(origin + path, { waitUntil: "networkidle" });
      await page.locator("#main .route-loading").waitFor({ state: "hidden" });
      if (path === "/") {
        await page.locator(".landing").waitFor();
        await page
          .waitForFunction(() => window.metrics.lcp !== null, null, {
            timeout: 2500,
          })
          .catch(() => {});
      }
      const data = await page.evaluate(() => {
        const assets = performance.getEntriesByType("resource"),
          bytes = (pattern) =>
            Math.round(
              assets
                .filter((e) => pattern.test(e.name))
                .reduce((a, b) => a + b.decodedBodySize, 0) / 1024,
            );
        return {
          jsKiB: bytes(/\.js(\?|$)/),
          cssKiB: bytes(/\.css(\?|$)/),
          ...window.metrics,
          cls: +window.metrics.cls.toFixed(3),
          content: !!document.querySelector("#main")?.innerText.trim(),
        };
      });
      console.log(
        path,
        JSON.stringify({
          ...data,
          products: calls.filter((p) => p === "/products").length,
          cms: calls.filter((p) => p === "/cms/public").length,
        }),
      );
      if (!baseline && path === "/trust")
        assert.equal(calls.filter((x) => x === "/products").length, 1);
      if (!baseline && path === "/")
        assert.equal(calls.filter((x) => x === "/cms/public").length, 3);
      if (!data.content) errors.push("blank " + path);
      if (
        !baseline &&
        [
          "/admin",
          "/messages",
          "/seller",
          "/academy",
          "/community",
          "/help",
          "/support",
          "/about",
          "/cart",
          "/offers",
          "/stories",
          "/collections",
        ].includes(path) &&
        calls.includes("/products")
      )
        errors.push("unused catalog " + path);
      await page.close();
    }
  if (extended) {
    const { page } = await openPage(390);
    await page.addInitScript(() =>
      localStorage.setItem("enab:interface-language", "en"),
    );
    await page.goto(origin + "/", { waitUntil: "networkidle" });
    await page.locator('html[lang="en"] .landing').waitFor();
    await page.locator("button.access-bubble").click();
    await page.locator("dialog.sheet[open]").waitFor();
    assert.equal(
      await page.locator('dialog.sheet input[type="checkbox"]').count(),
      3,
    );
    console.log("PASS English on demand");
    await page.close();
  }
  if (!baseline && !extended)
    for (const [width, reduce] of [
      [1280, false],
      [390, false],
      [390, true],
    ]) {
      const { page, calls } = await openPage(width, reduce);
      await page.addInitScript(() => {
        window.transitions = [];
        const animate = Element.prototype.animate;
        Element.prototype.animate = function (frames, opts) {
          const animation = animate.call(this, frames, opts);
          window.transitions.push(opts?.id);
          return animation;
        };
      });
      await page.goto(origin + "/", { waitUntil: "networkidle" });
      await page.locator(".landing").waitFor();
      const access = page.locator("button.access-bubble");
      await access.click();
      const sheet = page.locator("dialog.sheet[open]");
      await sheet.waitFor();
      assert.equal(
        await sheet.evaluate((el) => getComputedStyle(el).animationName),
        reduce ? "none" : "enab-pop",
      );
      await page.keyboard.press("Escape");
      await sheet.waitFor({ state: "hidden" });
      assert.equal(
        await access.evaluate((el) => el === document.activeElement),
        true,
      );
      await page.locator('.landing a[href="/products"]').first().click();
      await page.locator(".browse .tiles .tile").first().waitFor();
      await page.waitForLoadState("networkidle");
      const transitions = () =>
        page.evaluate(
          () => window.transitions.filter((x) => x === "enab-section").length,
        );

      assert.equal(await transitions(), reduce ? 0 : 1);
      assert.equal(calls.filter((p) => p === "/products").length, 1);
      await page.goBack();
      await page.locator(".landing").waitFor();
      assert.equal(await transitions(), reduce ? 0 : 2);
      if (!reduce) {
        await access.click();
        await sheet.getByLabel("Giảm chuyển động").check();
        await page.locator("body.still").waitFor();
        await page.keyboard.press("Escape");
        await access.click();
        assert.equal(
          await sheet.evaluate((el) => getComputedStyle(el).animationName),
          "none",
        );
        await page.keyboard.press("Escape");
        await page.locator('.landing a[href="/products"]').first().click();
        await page.locator(".browse .tiles .tile").first().waitFor();
        assert.equal(await transitions(), 2);
      }
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      console.log("PASS motion + history + focus", width, reduce);
      await page.close();
    }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
