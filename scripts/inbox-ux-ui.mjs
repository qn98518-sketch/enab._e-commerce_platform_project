// Local production bundle with synthetic Auth/API only; never a live UAT claim.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
const { parse } = require("dotenv");
const env = parse(
  readFileSync(new URL("../apps/web/.env.local", import.meta.url)),
);
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = process.env.INBOX_UI_BASE ?? "http://127.0.0.1:3023";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const actor = id(1),
  room = id(2),
  now = new Date().toISOString();
const user = {
  id: actor,
  email: "inbox-fixture@example.invalid",
  aud: "authenticated",
  role: "authenticated",
  email_confirmed_at: now,
  created_at: now,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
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
    .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
    .join(".") + ".synthetic-test-only";
const session = {
  access_token: token,
  refresh_token: "synthetic-only",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user,
};
const thread = {
  id: room,
  shopId: id(3),
  name: "Shop kiểm thử UX",
  side: "buyer",
  skuId: null,
  orderId: null,
  productName: null,
  lastBody: "Tin đã lưu trên máy chủ fixture",
  lastAt: now,
  unread: 0,
};
const messages = [
  {
    id: id(4),
    body: "Tin đã lưu trên máy chủ fixture",
    sentAt: now,
    sequence: 1,
    mine: false,
    senderSide: "shop",
  },
];
let historyDelay = 400,
  denied = false,
  authCalls = 0,
  writes = 0;
const requests = [],
  errors = [],
  metrics = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const context = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
  });
  await context.addInitScript(
    ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
    { key: `sb-${ref}-auth-token`, session },
  );
  await context.route("**/*.supabase.co/**", (r) => r.abort());
  await context.route("**/api/backend/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.slice("/api/backend".length);
    requests.push({ path, method: req.method() });
    const json = (value, status = 200) =>
      route
        .fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(value),
        })
        .catch(() => {});
    if (path === "/products") {
      await sleep(3000);
      return json([]);
    }
    if (path === "/auth/me") {
      authCalls++;
      await sleep(250);
      return json({
        id: actor,
        email: user.email,
        displayName: "Kiểm thử UX",
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    }
    if (path === "/commerce/cart")
      return json({
        ownerId: actor,
        id: id(5),
        revision: 1,
        lines: [],
        selectedSubtotal: 0,
      });
    if (path === "/inbox/conversations") {
      await sleep(250);
      return json({ items: [thread], hasMore: false });
    }
    if (path === "/inbox/notifications")
      return json({
        items: [
          {
            id: id(30),
            title: "Thông báo kiểm thử UX",
            body: "Mở hội thoại trong lúc xác nhận đọc chạy nền",
            createdAt: now,
            readAt: null,
            conversationId: room,
          },
        ],
        unread: 1,
        through: now,
        hasMore: false,
      });
    if (
      path === `/inbox/conversations/${room}/messages` &&
      req.method() === "GET"
    ) {
      await sleep(historyDelay);
      return denied
        ? json({ message: "Bạn không còn quyền truy cập hội thoại." }, 403)
        : json({ conversation: thread, items: messages, hasMore: false });
    }
    if (
      path === `/inbox/conversations/${room}/messages` &&
      req.method() === "POST"
    ) {
      writes++;
      const body = req.postDataJSON();
      await sleep(150);
      const sent = {
        id: id(10 + writes),
        body: body.body,
        sentAt: new Date().toISOString(),
        sequence: messages.length + 1,
        mine: true,
        senderSide: "buyer",
        authoredByMe: true,
      };
      messages.push(sent);
      return json(sent);
    }
    if (path.startsWith("/inbox/notifications/") && path.endsWith("/read")) {
      await sleep(2000);
      return json({ ok: true });
    }
    if (path.endsWith("/read")) return json({ ok: true });
    return json({ message: "Fixture route is not defined" }, 404);
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const firstStart = Date.now();
  await page.goto(base + "/messages", { waitUntil: "domcontentloaded" });
  await page.getByRole("status", { name: "Đang tải tin nhắn" }).waitFor();
  metrics.loadingLayoutMs = Date.now() - firstStart;
  await page.getByText(messages[0].body, { exact: true }).last().waitFor();
  metrics.firstMessageMs = Date.now() - firstStart;
  // Cold startup varies with the test machine's CPU. Dependency isolation is
  // asserted below by proving no catalog request is made; timings are reported.

  metrics.initialAuthChecks = authCalls;
  assert.ok(
    authCalls <= 2,
    "initial Auth checks must remain bounded; concurrency is tested separately",
  );
  assert.equal(
    requests.some((r) => r.path === "/products"),
    false,
    "direct inbox does not fetch an unrelated catalog",
  );
  await page.locator('a[href="/"]').first().click();
  historyDelay = 2000;
  const backStart = Date.now();
  await page
    .getByRole("link", { name: "Tin nhắn", exact: true })
    .first()
    .click();
  await page
    .getByText(messages[0].body, { exact: true })
    .last()
    .waitFor({ timeout: 1500 });
  metrics.returnToInboxMs = Date.now() - backStart;
  assert.ok(
    metrics.returnToInboxMs < 1000,
    "same-account cached messages should appear while revalidating",
  );
  const sentBody = "Tin mới đã được server fixture xác nhận";
  await page.getByLabel("Tin nhắn của bạn", { exact: true }).fill(sentBody);
  const sendStart = Date.now();
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await page
    .getByText(sentBody, { exact: true })
    .last()
    .waitFor({ timeout: 1200 });
  metrics.confirmedMessageMs = Date.now() - sendStart;
  assert.equal(writes, 1);
  await page
    .getByRole("button", { name: /^Thông báo/ })
    .first()
    .click();
  await page
    .getByRole("button")
    .filter({ hasText: "Thông báo kiểm thử UX" })
    .first()
    .waitFor();
  const noticeStart = Date.now();
  await page
    .getByRole("button")
    .filter({ hasText: "Thông báo kiểm thử UX" })
    .first()
    .click();
  await page
    .getByRole("heading", { name: "Tin nhắn", exact: true })
    .waitFor({ timeout: 1500 });
  metrics.notificationNavigationMs = Date.now() - noticeStart;
  assert.ok(
    metrics.notificationNavigationMs < 1000,
    "navigation must not wait for the 2s mark-read response",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "200%";
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
    "mobile/200% must not overflow",
  );
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.evaluate(() => {
    document.documentElement.style.fontSize = "100%";
  });
  denied = true;
  historyDelay = 50;
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await page
    .getByText("Bạn không còn quyền truy cập hội thoại.", { exact: true })
    .waitFor({ timeout: 5000 });
  assert.equal(
    await page.getByText(sentBody, { exact: true }).count(),
    0,
    "403 must remove the cached private history",
  );
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify(
      {
        mode: "local production bundle, synthetic API/Auth; no live writes",
        metrics,
        authCalls,
        writes,
        pageErrors: errors.length,
        checks: [
          "catalog-independent loading",
          "Auth coalescing",
          "memory return navigation",
          "committed send display",
          "403 cache removal",
          "mobile 390px/200%",
        ],
      },
      null,
      2,
    ),
  );
} finally {
  await browser.close();
}
