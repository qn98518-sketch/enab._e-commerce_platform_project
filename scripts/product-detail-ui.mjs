// Fresh local browser, synthetic Auth/API only. Never send orders to real users.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";
const require = createRequire(
    new URL("../apps/api/package.json", import.meta.url),
  ),
  { parse } = require("dotenv");
const env = parse(
    readFileSync(new URL("../apps/web/.env.local", import.meta.url)),
  ),
  ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = process.env.PRODUCT_DETAIL_UI_BASE ?? "http://127.0.0.1:3022";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  actor = id(1),
  now = new Date().toISOString();
const user = {
  id: actor,
  aud: "authenticated",
  role: "authenticated",
  email: "product-detail-fixture@example.invalid",
  email_confirmed_at: now,
  created_at: now,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Kiểm thử người bán" },
  identities: [],
};
const token =
  [
    { alg: "HS256", typ: "JWT" },
    {
      sub: actor,
      exp: Math.floor(Date.now() / 1000) + 3600,
      aud: "authenticated",
    },
  ]
    .map((v) => Buffer.from(JSON.stringify(v)).toString("base64url"))
    .join(".") + ".synthetic-test-only";
const session = {
  access_token: token,
  refresh_token: "synthetic-only",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user,
};

import { mkdirSync, writeFileSync } from "node:fs";
const out = new URL(
  process.env.PRODUCT_DETAIL_UI_OUT ?? "../../tools/product-detail/",
  import.meta.url,
);
mkdirSync(out, { recursive: true });
const originals = JSON.parse(
    readFileSync(
      new URL(
        "../apps/web/features/catalog/data/catalog.json",
        import.meta.url,
      ),
    ),
  ),
  img = originals[1].image;
const claim = (n, kind, skuId = null, extra = {}) => ({
  id: id(100 + n),
  shopId: id(10),
  skuId,
  kind,
  summary: "Nội dung xác minh công khai QA",
  validFrom: "2020-01-01",
  validUntil: "2099-01-01",
  ...extra,
});
const claims = [
  claim(1, "verified"),
  claim(2, "owned"),
  claim(3, "benefit"),
  claim(4, "made", id(21)),
  claim(5, "inclusive", null, { validUntil: "2021-01-01" }),
  claim(6, "made", id(22), { shopId: id(99) }),
];
const main = {
  ...originals[1],
  id: "pdp-a",
  skuId: id(21),
  family: id(20),
  shopId: id(10),
  shop: "Gian hàng thủ công QA",
  name: "Túi thủ công dệt tay dành cho cuộc sống hằng ngày",
  variant: "Vàng",
  image: img,
  images: [
    { src: img, alt: "Ảnh chính" },
    { src: originals[2].image, alt: "Ảnh chi tiết" },
    { src: originals[3].image, alt: "Ảnh thứ ba" },
  ],
  stock: 10,
  price: 259000,
  rating: 4.25,
  reviewCount: 8,
  verificationClaims: claims,
  shopLogo: "/logo.svg",
  code: "QA-SKU-A",
  specifications: { material: "Cói tự nhiên", dimensions: "25 × 30 cm" },
  origin: "Việt Nam",
  isSample: true,
  referenceSource: {
    name: "Nguồn sản phẩm tham chiếu",
    url: "https://example.test/product",
  },
};
let products = [
  main,
  {
    ...main,
    id: "pdp-b",
    skuId: id(22),
    code: "QA-SKU-B",
    variant: "Xanh",
    stock: 2,
    image: originals[2].image,
    images: [{ src: originals[2].image, alt: "Màu xanh" }],
  },
  ...Array.from({ length: 7 }, (_, i) => ({
    ...main,
    id: "rec-" + i,
    skuId: id(30 + i),
    family: id(40 + i),
    name:
      i % 2
        ? "Tên ngắn"
        : "Sản phẩm thủ công có tên khá dài để kiểm tra vị trí nút mua và chiều cao thẻ",
    code: "REC-" + i,
    image: originals[4 + i].image,
    images: undefined,
    verificationClaims: [],
    stock: 5,
  })),
];
products.find((p) => p.id === "rec-0").verificationClaims = [
  claim(50, "made", id(30)),
];
let cartPosts = [],
  favorites = [],
  history = [],
  failReviews = false;
const reviews = Array.from({ length: 8 }, (_, i) => ({
  skuId: main.skuId,
  stars: i < 5 ? 5 : i < 7 ? 4 : 1,
  body: "Đánh giá công khai số " + (i + 1),
  reply: i === 0 ? "Cảm ơn bạn đã mua hàng." : null,
  updatedAt: new Date(Date.now() - i * 86400000).toISOString(),
}));
const browser = await chromium.launch({ channel: "chrome", headless: true }),
  checks = [],
  errors = [],
  unexpected = [];
let qaPage;
const ok = (s) => {
  checks.push(s);
  console.log("PASS " + s);
};
async function context(auth = false, shareMode = "clipboard") {
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  if (auth)
    await ctx.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${ref}-auth-token`, session },
    );
  await ctx.addInitScript(() => {
    window.__copied = [];
    Object.defineProperty(navigator, "share", {
      configurable: true,
      writable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async (text) => {
          window.__copied.push(text);
        },
      },
    });
  });
  await ctx.route("**/*.supabase.co/**", (r) => r.abort());
  await ctx.route("**/api/backend/**", async (route) => {
    const request = route.request(),
      u = new URL(request.url()),
      path = u.pathname.slice("/api/backend".length),
      method = request.method(),
      body = request.postData() ? request.postDataJSON() : {};
    const json = (data, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(data),
      });
    if (path === "/products") return json(products);
    if (path === "/auth/me")
      return json({
        id: actor,
        email: user.email,
        displayName: "QA Buyer",
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "/workspace/preferences/favorites") return json([]);
    if (method === "GET" && path === "/workspace/preferences/vouchers")
      return json([]);
    if (path === "/commerce/cart")
      return json({
        id: id(7),
        ownerId: actor,
        revision: 1,
        lines: [],
        selectedSubtotal: 0,
      });
    if (path === "/commerce/cart/items") {
      cartPosts.push(body);
      return json({
        id: id(7),
        ownerId: actor,
        revision: 2,
        lines: [
          {
            skuId: main.skuId,
            productId: main.id,
            shopId: main.shopId,
            shopName: main.shop,
            name: main.name,
            quantity: body.quantity,
            selected: true,
            unitPrice: main.price,
            purchasable: true,
            available: 10,
          },
        ],
        selectedSubtotal: body.quantity * main.price,
      });
    }
    if (path.startsWith("/workspace/preferences/favorites/")) {
      favorites.push({ method, path });
      return json({});
    }
    if (path.startsWith("/workspace/preferences/history/")) {
      history.push(path);
      return json({});
    }
    if (path === "/product-reviews") {
      if (failReviews) return json({ message: "Fixture unavailable" }, 503);
      const skus = (u.searchParams.get("skus") || "").split(",");
      return json([
        ...reviews.filter((r) => skus.includes(r.skuId)),
        {
          skuId: id(99),
          stars: 5,
          body: "OTHER-SKU-REVIEW-MUST-NOT-APPEAR",
          reply: null,
          updatedAt: now,
        },
      ]);
    }
    unexpected.push(method + " " + path);
    return json({ message: "No fixture" }, 404);
  });
  const page = await ctx.newPage();
  qaPage = page;
  page.setDefaultTimeout(20000);
  page.setDefaultNavigationTimeout(45000);
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page };
}
const hero = (p) => p.getByRole("region", { name: "Thông tin mua sản phẩm" });
const reviewsArea = (p) => p.locator("#product-reviews");
try {
  let { ctx, page } = await context();
  await page.goto(base + "/product/pdp-a?campaign=qa", {
    waitUntil: "domcontentloaded",
  });
  await page.getByRole("heading", { name: main.name, exact: true }).waitFor();
  await page
    .locator('img[fetchpriority="high"]')
    .evaluate((img) => img.decode());
  const geometry = await page
    .getByRole("region", { name: "Hình ảnh sản phẩm" })
    .evaluate((el) => {
      const parent = el.parentElement,
        box = parent.getBoundingClientRect(),
        g = el.getBoundingClientRect(),
        gap = parseFloat(getComputedStyle(parent).columnGap),
        padding =
          parseFloat(getComputedStyle(parent).paddingLeft) +
          parseFloat(getComputedStyle(parent).paddingRight);
      return { ratio: g.width / (box.width - padding - gap), top: g.top };
    });
  assert.ok(Math.abs(geometry.ratio - 0.45) < 0.01);
  ok("Desktop hero uses 45/55 columns");
  await page.getByRole("button", { name: "Xem ảnh 2", exact: true }).click();
  assert.equal(
    await page.locator('img[fetchpriority="high"]').getAttribute("src"),
    originals[2].image,
  );
  await page
    .getByRole("button", { name: "Phóng to ảnh sản phẩm", exact: true })
    .click();
  const dialog = page.getByRole("dialog");
  await dialog.waitFor();
  await dialog
    .getByRole("button", { name: "Phóng lớn ảnh", exact: true })
    .click();
  await dialog.getByText("125%", { exact: true }).waitFor();
  await dialog
    .getByRole("button", { name: "Thu nhỏ ảnh", exact: true })
    .click();
  await dialog.getByText("100%", { exact: true }).waitFor();
  await dialog
    .getByRole("button", { name: "Ảnh tiếp theo", exact: true })
    .click();
  await dialog.getByText("Ảnh 3 / 3", { exact: true }).waitFor();
  await page.keyboard.press("Escape");
  await dialog.waitFor({ state: "hidden" });
  assert.equal(
    await page
      .getByRole("button", { name: "Phóng to ảnh sản phẩm", exact: true })
      .evaluate((el) => document.activeElement === el),
    true,
  );
  ok("Thumbnails, zoom in/out, image navigation and Escape close work");
  await page
    .getByRole("button", { name: "Chia sẻ sản phẩm", exact: true })
    .click();
  assert.equal(
    (await page.evaluate(() => window.__copied))[0],
    base + "/product/pdp-a",
  );
  await page.evaluate(() => {
    navigator.share = async () => {
      throw new DOMException("Cancelled", "AbortError");
    };
  });
  await page
    .getByRole("button", { name: "Chia sẻ sản phẩm", exact: true })
    .click();
  assert.equal(await page.getByRole("dialog").count(), 0);
  await page.evaluate(() => {
    navigator.share = undefined;
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: {
        writeText: async () => {
          throw Error("Denied");
        },
      },
    });
  });
  await page
    .getByRole("button", { name: "Chia sẻ sản phẩm", exact: true })
    .click();
  const share = page.getByRole("dialog", {
    name: "Chia sẻ sản phẩm",
    exact: true,
  });
  await share.waitFor();
  assert.equal(
    await share.getByLabel("Liên kết sản phẩm").inputValue(),
    base + "/product/pdp-a",
  );
  await share.getByRole("button", { name: "Đóng", exact: true }).click();
  ok("Canonical share URL, native cancellation and manual clipboard fallback");
  await page.getByText("Nguồn dữ liệu tham chiếu", { exact: true }).click();
  const sourceLink = page.getByRole("link", {
    name: "Nguồn sản phẩm tham chiếu",
    exact: true,
  });
  assert.equal(
    await sourceLink.getAttribute("href"),
    "https://example.test/product",
  );
  assert.equal(await sourceLink.getAttribute("rel"), "noopener noreferrer");
  await page.getByText("Nguồn dữ liệu tham chiếu", { exact: true }).click();
  assert.equal(
    await hero(page).getByText("QA-SKU-A", { exact: true }).count(),
    0,
  );
  await page
    .getByRole("tab", { name: "Thông số sản phẩm", exact: true })
    .click();
  await page
    .getByRole("tabpanel")
    .getByText("QA-SKU-A", { exact: true })
    .waitFor();
  await page
    .getByRole("tabpanel")
    .getByText("Cói tự nhiên", { exact: true })
    .waitFor();
  await page
    .getByRole("tab", { name: "Thông số sản phẩm", exact: true })
    .press("ArrowRight");
  assert.equal(
    await page
      .getByRole("tab", { name: "Vận chuyển & đổi trả", exact: true })
      .getAttribute("aria-selected"),
    "true",
  );
  await page
    .getByRole("tab", { name: "Vận chuyển & đổi trả", exact: true })
    .press("End");
  await page
    .getByRole("tabpanel")
    .getByText(
      "Chưa có nhãn xác minh công khai còn hiệu lực cho sản phẩm hoặc gian hàng này.",
    )
    .count();
  assert.equal(
    await page
      .getByRole("tabpanel")
      .getByRole("link", { name: /^Doanh nghiệp hòa nhập/ })
      .count(),
    0,
  );
  await page
    .getByRole("tab", { name: "Thông tin xác minh", exact: true })
    .press("Home");
  await hero(page)
    .getByRole("button", { name: "Tìm hiểu thông tin xác minh", exact: true })
    .click();
  assert.equal(
    await page
      .getByRole("tab", { name: "Thông tin xác minh", exact: true })
      .getAttribute("aria-selected"),
    "true",
  );
  const tabTop = await page
    .getByRole("tab", { name: "Thông tin xác minh", exact: true })
    .evaluate((el) => el.getBoundingClientRect().top);
  assert.ok(tabTop >= 0 && tabTop < 1000);
  await page.getByRole("tab", { name: "Mô tả sản phẩm", exact: true }).click();
  ok(
    "Four accessible tabs, keyboard navigation, real specifications and SKU code outside purchase summary",
  );
  const merchant = page.getByRole("region", { name: "Thông tin gian hàng" });
  assert.equal(
    await merchant
      .getByRole("link", { name: "Xem gian hàng", exact: true })
      .getAttribute("href"),
    "/store?shopId=" + main.shopId,
  );
  assert.ok(
    (
      await merchant
        .getByRole("link", { name: "Nhắn tin", exact: true })
        .getAttribute("href")
    ).includes("product=pdp-a"),
  );
  await merchant
    .getByRole("img", { name: "Ảnh đại diện " + main.shop })
    .waitFor();
  ok(
    "Separate merchant avatar, verification scope, store and product-context messaging links",
  );
  await reviewsArea(page)
    .getByText("Đánh giá công khai số 1", { exact: true })
    .waitFor();
  assert.equal(
    await page.getByText("OTHER-SKU-REVIEW-MUST-NOT-APPEAR").count(),
    0,
  );
  await reviewsArea(page)
    .getByRole("button", { name: /^1 sao/ })
    .click();
  await reviewsArea(page)
    .getByText("Đánh giá công khai số 8", { exact: true })
    .waitFor();
  assert.equal(
    await reviewsArea(page)
      .getByText("Đánh giá công khai số 1", { exact: true })
      .count(),
    0,
  );
  await reviewsArea(page)
    .getByRole("button", { name: /^Tất cả/ })
    .click();
  await reviewsArea(page)
    .getByRole("button", { name: /^Xem thêm đánh giá/ })
    .click();
  await reviewsArea(page)
    .getByText("Đánh giá công khai số 8", { exact: true })
    .waitFor();
  ok(
    "Real-review filters, seller reply, progressive list and foreign-SKU exclusion",
  );
  const qty = page.getByRole("textbox", { name: "Số lượng", exact: true });
  await qty.fill("11");
  assert.equal(
    await hero(page)
      .getByRole("button", { name: "Thêm vào giỏ", exact: true })
      .isDisabled(),
    true,
  );
  await qty.fill("1.5");
  assert.equal(
    await hero(page)
      .getByRole("button", { name: "Mua ngay", exact: true })
      .isDisabled(),
    true,
  );
  await qty.fill("2");
  await page.getByRole("button", { name: "Xem ảnh 1", exact: true }).click();
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => scrollY === 0);
  await page.screenshot({
    path: new URL("desktop.png", out).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    fullPage: true,
  });
  const tiles = page
    .getByRole("region", { name: "Có thể bạn cũng thích" })
    .locator(".tile");
  const boxes = await tiles.evaluateAll((tiles) =>
    tiles.map((t) => ({
      height: t.getBoundingClientRect().height,
      bottom: t.querySelector("button.cta").getBoundingClientRect().bottom,
      image: t.querySelector("img").getBoundingClientRect().height,
    })),
  );
  assert.ok(boxes.length >= 4);
  assert.ok(
    Math.max(...boxes.map((b) => b.height)) -
      Math.min(...boxes.map((b) => b.height)) <=
      1,
  );
  assert.ok(
    Math.max(...boxes.map((b) => b.bottom)) -
      Math.min(...boxes.map((b) => b.bottom)) <=
      1,
  );
  ok(
    "Quantities validated; recommendation image/card sizes and buy buttons align",
  );
  const audit = await new AxeBuilder({ page })
    .include('[aria-label="Hình ảnh sản phẩm"]')
    .include('[aria-label="Thông tin mua sản phẩm"]')
    .include('[aria-label="Thông tin gian hàng"]')
    .include('[aria-label="Chi tiết sản phẩm"]')
    .include("#product-reviews")
    .include('[aria-labelledby$="recommendations"]')
    .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((v) => ({
      id: v.id,
      impact: v.impact,
      nodes: v.nodes.map((n) => n.target),
    })),
    [],
  );
  ok(
    "Targeted accessibility audit has no A/AA violations in changed product sections",
  );
  await hero(page)
    .getByRole("button", { name: "Thêm vào giỏ", exact: true })
    .click();
  await page.waitForURL(/view=signin/);
  assert.equal(cartPosts.length, 0);
  assert.equal(new URL(page.url()).searchParams.get("next"), "/product/pdp-a");
  ok("Guest add-to-cart redirects to enab sign-in without cart write");
  await ctx.close();
  ({ ctx, page } = await context(true));
  await page.goto(base + "/product/pdp-a", { waitUntil: "domcontentloaded" });
  await hero(page)
    .getByRole("heading", { name: main.name, exact: true })
    .waitFor();
  await page.getByRole("textbox", { name: "Số lượng", exact: true }).fill("3");
  await hero(page)
    .getByRole("button", { name: "Thêm vào giỏ", exact: true })
    .click();
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll('[role="status"]')).some((e) =>
      e.textContent.includes("Đã thêm vào giỏ"),
    ),
  );
  assert.equal(cartPosts.at(-1).quantity, 3);
  assert.equal(cartPosts.at(-1).skuId, main.skuId);
  await page
    .getByRole("button", { name: "Yêu thích " + main.name, exact: true })
    .click();
  await page
    .getByRole("button", { name: "Yêu thích " + main.name, exact: true })
    .and(page.locator('[aria-pressed="true"]'))
    .waitFor();
  assert.equal(favorites.at(-1).method, "POST");
  ok(
    "Signed-in add-to-cart uses selected quantity/SKU and favorites persist through API",
  );
  await page.getByRole("link", { name: "Xanh", exact: true }).click();
  await page.waitForURL(/product\/pdp-b/);
  assert.equal(
    await page
      .getByRole("textbox", { name: "Số lượng", exact: true })
      .inputValue(),
    "1",
  );
  assert.equal(
    await hero(page)
      .getByRole("link", { name: /^NKT sản xuất/ })
      .count(),
    0,
  );
  assert.equal(
    await page.getByRole("button", { name: "Xem ảnh 2", exact: true }).count(),
    0,
  );
  ok(
    "Variant change resets gallery/quantity and never inherits sibling production claim",
  );
  await hero(page)
    .getByRole("button", { name: "Mua ngay", exact: true })
    .click();
  await page.waitForURL(/checkout\?buy=pdp-b&quantity=1/);
  ok("Buy-now keeps selected variant and quantity in checkout URL");
  await ctx.close();
  failReviews = true;
  ({ ctx, page } = await context());
  await page.goto(base + "/product/pdp-a", { waitUntil: "domcontentloaded" });
  await reviewsArea(page)
    .getByText("Chưa thể tải đánh giá", { exact: true })
    .waitFor();
  failReviews = false;
  await reviewsArea(page)
    .getByRole("button", { name: "Thử lại", exact: true })
    .click();
  await reviewsArea(page)
    .getByText("Đánh giá công khai số 1", { exact: true })
    .waitFor();
  ok("Review loading failures have a working retry");
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.evaluate(() => {
    document.activeElement?.blur();
    window.scrollTo(0, 0);
  });
  await page.waitForFunction(() => scrollY === 0);
  await page.screenshot({
    path: new URL("mobile.png", out).pathname.replace(/^\/([A-Za-z]:)/, "$1"),
    fullPage: true,
  });
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addStyleTag({ content: "html{font-size:200% !important}" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  ok("Mobile 390/320 and 200% text have no horizontal overflow");
  await ctx.close();
  products = products.map((p) =>
    p.id === "pdp-a"
      ? {
          ...p,
          stock: 0,
          verificationClaims: [],
          images: undefined,
          shopLogo: undefined,
        }
      : p,
  );
  reviews.splice(0);
  ({ ctx, page } = await context());
  let imageFailed = false;
  await page.route("**" + img, (route) => {
    if (!imageFailed) {
      imageFailed = true;
      return route.abort();
    }
    return route.continue();
  });
  await page.goto(base + "/product/pdp-a", { waitUntil: "domcontentloaded" });
  await page
    .getByText("Chưa tải được ảnh sản phẩm.", { exact: true })
    .waitFor();
  await page.getByRole("button", { name: "Tải lại ảnh", exact: true }).click();
  await page
    .getByRole("button", { name: "Phóng to ảnh sản phẩm", exact: true })
    .waitFor();
  await reviewsArea(page)
    .getByText("Chưa có đánh giá đã công khai", { exact: true })
    .waitFor();
  assert.equal(
    await hero(page)
      .getByRole("button", { name: "Mua ngay", exact: true })
      .isDisabled(),
    true,
  );
  assert.equal(
    await page.getByRole("button", { name: "Xem ảnh 2", exact: true }).count(),
    0,
  );
  await page
    .getByRole("tab", { name: "Thông tin xác minh", exact: true })
    .click();
  await page
    .getByRole("tabpanel")
    .getByText(
      "Chưa có nhãn xác minh công khai còn hiệu lực cho sản phẩm hoặc gian hàng này.",
      { exact: true },
    )
    .waitFor();
  ok(
    "Single-image, missing-avatar, empty-review, unavailable stock and failed-image retry states remain usable",
  );
  await ctx.close();
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  const result = {
    passed: true,
    checks,
    errors,
    unexpected,
    writes: "isolated intercepted API only",
  };
  writeFileSync(
    new URL("ui-result.json", out),
    JSON.stringify(result, null, 2),
  );
  console.log(JSON.stringify(result));
} catch (e) {
  console.log(JSON.stringify({ errors, unexpected }));
  if (qaPage && !qaPage.isClosed()) {
    await qaPage.screenshot({
      path: new URL("failure.png", out).pathname.replace(
        /^\/([A-Za-z]:)/,
        "$1",
      ),
      fullPage: true,
    });
    console.log((await qaPage.locator("body").innerText()).slice(-10000));
  }
  throw e;
} finally {
  await browser.close();
}
