// Fresh local browser, synthetic Auth/API only. Never send orders to real users.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
const require = createRequire(
    new URL("../apps/api/package.json", import.meta.url),
  ),
  { parse } = require("dotenv");
const env = parse(
    readFileSync(new URL("../apps/web/.env.local", import.meta.url)),
  ),
  ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = process.env.CHECKOUT_UI_BASE ?? "http://127.0.0.1:3020";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  actor = id(1),
  now = new Date().toISOString();
const user = {
  id: actor,
  aud: "authenticated",
  role: "authenticated",
  email: "checkout-fixture@example.invalid",
  email_confirmed_at: now,
  created_at: now,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Kiểm thử checkout" },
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
let revision = 1,
  priceChange = true,
  loseResponse = true,
  failCart = false,
  posts = 0;
const requests = [],
  quotes = new Map(),
  placed = new Map();
let lines = [
  {
    skuId: id(11),
    productId: "fixture-a",
    shopId: id(21),
    shopName: "Gian hàng kiểm thử A",
    name: "Túi thủ công kiểm thử",
    variant: "Xanh",
    image: null,
    quantity: 1,
    selected: true,
    unitPrice: 259000,
    available: 3,
    purchasable: true,
  },
  {
    skuId: id(12),
    productId: "fixture-b",
    shopId: id(22),
    shopName: "Gian hàng kiểm thử B",
    name: "Sổ tay kiểm thử",
    variant: "A5",
    image: null,
    quantity: 1,
    selected: true,
    unitPrice: 100000,
    available: 4,
    purchasable: true,
  },
  {
    skuId: id(13),
    productId: "fixture-c",
    shopId: id(22),
    shopName: "Gian hàng kiểm thử B",
    name: "Dòng chưa chọn",
    variant: null,
    image: null,
    quantity: 1,
    selected: false,
    unitPrice: 75000,
    available: 4,
    purchasable: true,
  },
];
function cart() {
  return {
    ownerId: actor,
    id: id(5),
    revision,
    lines,
    selectedSubtotal: lines
      .filter((l) => l.selected)
      .reduce((n, l) => n + l.quantity * l.unitPrice, 0),
  };
}
function priced(code = "", delivery = "standard") {
  const selected = lines.filter((l) => l.selected),
    subtotal = selected.reduce((n, l) => n + l.quantity * l.unitPrice, 0),
    discount =
      code === "ENAB10" ? Math.min(Math.round(subtotal * 0.1), 30000) : 0,
    groups = [];
  let used = 0,
    cumulative = 0;
  for (const l of selected) {
    let g = groups.find((g) => g.shopId === l.shopId);
    if (!g) {
      g = {
        shopId: l.shopId,
        shopName: l.shopName,
        lines: [],
        subtotal: 0,
        shipping: delivery === "express" ? 40000 : 25000,
        discount: 0,
        extraFees: 0,
        total: 0,
      };
      groups.push(g);
    }
    cumulative += l.unitPrice * l.quantity;
    const end = Math.round((cumulative * discount) / subtotal),
      part = end - used;
    used = end;
    g.lines.push({ ...l, lineTotal: l.unitPrice * l.quantity, discount: part });
    g.subtotal += l.unitPrice * l.quantity;
    g.discount += part;
    g.total = g.subtotal - g.discount + g.shipping;
  }
  return {
    id: crypto.randomUUID(),
    createdAt: now,
    expiresAt: new Date(Date.now() + 600000).toISOString(),
    source: "personal",
    cartId: id(5),
    revision,
    code,
    groups,
    subtotal,
    shipping: groups.reduce((n, g) => n + g.shipping, 0),
    discount,
    extraFees: 0,
    total: groups.reduce((n, g) => n + g.total, 0),
    voucherId: code ? id(80) : null,
    canConfirm: !!selected.length,
    issues: [],
  };
}
const sample = JSON.parse(
  readFileSync(
    new URL("../apps/web/features/catalog/data/catalog.json", import.meta.url),
  ),
)[0];
const products = lines.map((l) => ({
  ...sample,
  id: l.productId,
  skuId: l.skuId,
  shopId: l.shopId,
  shop: l.shopName,
  name: l.name,
  price: l.unitPrice,
  stock: l.available,
  made: false,
  verificationClaims: [],
}));
const browser = await chromium.launch({ headless: true, channel: "chrome" }),
  errors = [];
try {
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
  });
  await ctx.addInitScript(
    ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
    { key: `sb-${ref}-auth-token`, session },
  );
  await ctx.route("**/*.supabase.co/**", (r) => r.abort());
  await ctx.route("**/api/backend/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.slice("/api/backend".length),
      body = req.postData() ? req.postDataJSON() : {};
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
        displayName: "Kiểm thử checkout",
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "/account")
      return json({
        addresses: [],
        availablePayments: ["cod"],
        paymentChoice: "cod",
      });
    if (path === "/verification/public")
      return json({ claims: [], shops: [], sampleGroups: [] });
    if (path === "/commerce/cart")
      return failCart
        ? json({ message: "Máy chủ tạm thời chưa sẵn sàng." }, 503)
        : json(cart());
    if (path.startsWith("/commerce/cart/items/") && req.method() === "PATCH") {
      const l = lines.find((l) => l.skuId === path.split("/").at(-1));
      Object.assign(
        l,
        body.quantity !== undefined
          ? { quantity: body.quantity }
          : { selected: body.selected },
      );
      revision++;
      return json(cart());
    }
    if (path === "/commerce/cart/price") {
      if (body.code && !["ENAB10"].includes(body.code))
        return json(
          { code: "VOUCHER_INVALID", message: "Mã không hợp lệ." },
          400,
        );
      return json(priced(body.code));
    }
    if (path === "/commerce/quotes") {
      const q = { ...priced(body.code, body.delivery), input: body };
      quotes.set(q.id, q);
      return json(q);
    }
    if (path === "/commerce/checkouts") {
      posts++;
      requests.push(body);
      const q = quotes.get(body.quoteId);
      if (priceChange) {
        priceChange = false;
        lines[0].unitPrice = 260000;
        const next = {
          ...priced(q.input.code, q.input.delivery),
          input: q.input,
        };
        quotes.set(next.id, next);
        return json(
          {
            status: "changed",
            quote: next,
            changes: [
              "Túi thủ công kiểm thử: giá đổi từ 259.000 ₫ thành 260.000 ₫.",
            ],
          },
          409,
        );
      }
      const orders = q.groups.map((g, i) => ({
        id: id(100 + i),
        number: String(100 + i),
        checkoutId: q.id,
        shopId: g.shopId,
        shopName: g.shopName,
        status: "pending",
        paymentStatus: "unpaid",
        method: "cod",
        createdAt: now,
        recipient: q.input.recipient,
        invoice: q.input.invoice ?? null,
        delivery: q.input.delivery,
        subtotal: g.subtotal,
        shipping: g.shipping,
        discount: g.discount,
        extraFees: 0,
        total: g.total,
        lines: g.lines,
      }));
      const result = { status: "placed", checkoutId: q.id, orders };
      placed.set(q.id, result);
      lines = lines.filter((l) => !l.selected);
      revision++;
      if (loseResponse) {
        loseResponse = false;
        return route.abort();
      }
      return json(result);
    }
    if (path.startsWith("/commerce/checkouts/")) {
      const id = path.split("/").at(-1);
      return json(placed.get(id) ?? { status: "ready", quote: quotes.get(id) });
    }
    if (path === "/commerce/orders")
      return json([...placed.values()].flatMap((v) => v.orders));
    return json({ message: "Unexpected test request" }, 404);
  });
  const page = await ctx.newPage();
  page.setDefaultTimeout(45000);
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/cart");
  await page.getByRole("heading", { name: "Giỏ hàng", exact: true }).waitFor();
  await page.getByLabel("Mã giảm giá", { exact: true }).fill("BAD");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Mã không hợp lệ" })
    .waitFor();
  assert.equal(lines.length, 3);
  await page.getByLabel("Mã giảm giá", { exact: true }).fill("ENAB10");
  await page.getByRole("button", { name: "Áp dụng", exact: true }).click();
  await page.getByText("Đã áp dụng ENAB10", { exact: true }).waitFor();
  await page
    .getByRole("checkbox", { name: "Chọn Sổ tay kiểm thử · A5", exact: true })
    .uncheck();
  await page
    .locator(".ck-grand dd")
    .filter({ hasText: /258.100/ })
    .waitFor();
  await page
    .getByRole("checkbox", { name: "Chọn Sổ tay kiểm thử · A5", exact: true })
    .check();
  await page
    .locator(".ck-grand dd")
    .filter({ hasText: /379.000/ })
    .waitFor();
  await page
    .getByRole("button", { name: "Tiếp tục đặt hàng", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Rà soát đơn hàng", exact: true })
    .click();
  await page.locator('[aria-invalid="true"]').first().waitFor();
  await page
    .getByLabel("Họ và tên", { exact: true })
    .fill("Người mua kiểm thử");
  await page.getByLabel("Số điện thoại", { exact: true }).fill("0900000000");
  await page.getByLabel("Tỉnh/thành phố", { exact: true }).fill("Hà Nội");
  await page
    .getByLabel("Địa chỉ chi tiết", { exact: true })
    .fill("Địa chỉ kiểm thử UI");
  await page
    .getByRole("button", { name: "Rà soát đơn hàng", exact: true })
    .click();
  await page
    .getByRole("heading", { name: "Rà soát trước khi đặt", exact: true })
    .waitFor();
  await page
    .getByRole("button", { name: "Chỉnh sửa thông tin", exact: true })
    .click();
  assert.equal(
    await page.getByLabel("Họ và tên", { exact: true }).inputValue(),
    "Người mua kiểm thử",
  );
  await page
    .getByLabel("Hình thức giao hàng", { exact: true })
    .selectOption("express");
  await page
    .getByRole("button", { name: "Rà soát đơn hàng", exact: true })
    .click();
  await page
    .locator(".ck-grand dd")
    .filter({ hasText: /409.000/ })
    .waitFor();
  await page
    .getByRole("button", { name: "Xác nhận đặt 2 đơn COD", exact: true })
    .click();
  await page
    .getByText("Báo giá mới cần bạn xác nhận lại", { exact: true })
    .waitFor();
  assert.equal(placed.size, 0);
  await page
    .getByRole("button", { name: "Xác nhận đặt 2 đơn COD", exact: true })
    .click();
  await page
    .getByRole("heading", {
      name: "Đang kiểm tra kết quả xác nhận",
      exact: true,
    })
    .waitFor();
  assert.equal(placed.size, 1);
  assert.notEqual(requests[0].requestKey, requests[1].requestKey);
  await page.reload();
  await page
    .getByRole("heading", { name: "Đã tạo 2 đơn hàng", exact: true })
    .waitFor();
  assert.equal(posts, 2, "Reload must query server, not repeat order creation");
  assert.equal(lines.length, 1);
  assert.equal(lines[0].productId, "fixture-c");
  assert.equal(await page.getByText(/Thanh toán thử/).count(), 0);
  async function checkLayout() {
    for (const [width, scale] of [
      [1440, 100],
      [390, 100],
      [390, 200],
      [320, 100],
    ]) {
      await page.setViewportSize({ width, height: 900 });
      await page.evaluate(
        (s) => (document.documentElement.style.fontSize = s + "%"),
        scale,
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      );
      if (overflow) {
        console.log(
          await page.evaluate(() =>
            [...document.querySelectorAll("body *")]
              .map((e) => ({
                tag: e.tagName,
                cls: e.className,
                left: e.getBoundingClientRect().left,
                right: e.getBoundingClientRect().right,
              }))
              .filter((e) => e.left < -1 || e.right > innerWidth + 1)
              .slice(0, 20),
          ),
        );
        await page.screenshot({
          path: fileURLToPath(
            new URL(
              "../node_modules/.cache/enab-checkout-ui-overflow.png",
              import.meta.url,
            ),
          ),
          fullPage: true,
        });
      }
      assert.equal(overflow, false, `layout overflow ${width}/${scale}`);
      const collapsedPrices = await page
        .locator(".ck-cloud .ck-order-items strong")
        .evaluateAll(
          (elements) =>
            elements.filter(
              (e) =>
                e.getBoundingClientRect().height >
                parseFloat(getComputedStyle(e).lineHeight) * 1.5,
            ).length,
        );
      assert.equal(
        collapsedPrices,
        0,
        "Prices must not collapse into vertical text",
      );
    }
  }
  await checkLayout();
  for (const route of ["/cart", "/checkout", "/orders"]) {
    await page.goto(base + route);
    await page.locator(".ck-cloud").waitFor();
    await page
      .getByText("Đang tải dữ liệu từ máy chủ…", { exact: true })
      .waitFor({ state: "hidden" });
    await checkLayout();
  }
  failCart = true;
  await page.goto(base + "/cart");
  await page
    .getByRole("heading", { name: "Chưa thể tải dữ liệu", exact: true })
    .waitFor();
  assert.equal(
    await page
      .getByRole("heading", { name: "Giỏ hàng đang trống", exact: true })
      .count(),
    0,
  );
  failCart = false;
  await page
    .getByRole("button", { name: "Tải lại trạng thái", exact: true })
    .click();
  await page.getByText("Dòng chưa chọn", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Passed checkout UI: invalid-code preservation, exact VND total, multi-shop cap, selected-only cart, fields retained, delivery repricing, explicit changed-quote consent, response-loss recovery after reload, COD unpaid, mobile/200%. Auth/API mocked; no cloud orders committed.",
  );
} finally {
  await browser.close();
}
