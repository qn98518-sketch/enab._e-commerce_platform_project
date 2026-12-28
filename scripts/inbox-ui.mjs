// Isolated UI tests: synthetic session + mocked network in a fresh browser.
// No real Auth account, message, notification or email is created in Supabase.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const require = createRequire(new URL("../apps/api/package.json", import.meta.url));
const { parse } = require("dotenv");
const env = parse(
  readFileSync(new URL("../apps/web/.env.local", import.meta.url)),
);
const base = process.env.INBOX_UI_BASE ?? "http://127.0.0.1:3020";
assert.ok(
  /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(base),
  "Only loopback UI test servers are allowed",
);
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const actor = "00000000-0000-4000-8000-000000000001",
  room = "00000000-0000-4000-8000-000000000002",
  shop = "00000000-0000-4000-8000-000000000003";
const now = new Date().toISOString();
const user = {
  id: actor,
  aud: "authenticated",
  role: "authenticated",
  email: "ui-fixture@example.invalid",
  email_confirmed_at: now,
  created_at: now,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Kiểm thử UI" },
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
    .join(".") + ".synthetic-not-a-real-signature";
const session = {
  access_token: token,
  refresh_token: "synthetic-test-only",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user,
};
const browser = await chromium.launch({ headless: true, channel: "chrome" });
const errors = [];
let mode = "empty",
  failSend = true;
let openCalls = 0,
  failOpen = true,
  releaseOpen;
const sentKeys = [],
  sent = [];
const conversation = {
  id: room,
  shopId: shop,
  name: "Gian hàng kiểm thử API",
  side: "buyer",
  skuId: null,
  orderId: null,
  productName: null,
  lastBody: null,
  lastAt: null,
  unread: 0,
};
let unread = 0, countCalls = 0, listCalls = 0;
async function context(authenticated) {
  const ctx = await browser.newContext({ serviceWorkers: "block" });
  if (authenticated)
    await ctx.addInitScript(
      ({ storageKey, session }) => {
        localStorage.setItem(storageKey, JSON.stringify(session));
        localStorage.setItem(
          "enab-inbox-v1",
          '[{"name":"Legacy fake thread"}]',
        );
        localStorage.setItem("enab-notice-reads-v1", '["order"]');
      },
      { storageKey: `sb-${ref}-auth-token`, session },
    );
  await ctx.route("**/*.supabase.co/**", (r) => r.abort());
  await ctx.route("**/api/backend/**", async (route) => {
    const request = route.request(),
      url = new URL(request.url()),
      path = url.pathname.slice("/api/backend".length);
    const json = (body, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        headers: { "Cache-Control": "no-store" },
        body: JSON.stringify(body),
      });
    if (path === "/products") return json([]);
    if (path === "/auth/me")
      return authenticated
        ? json({
            id: actor,
            email: user.email,
            displayName: "Kiểm thử UI",
            shops:
              mode === "own-shop"
                ? [{ id: shop, name: "Gian hàng của tôi" }]
                : [],
            preferences: {},
            expiresAt: new Date(Date.now() + 86400000).toISOString(),
          })
        : json({ message: "Vui lòng đăng nhập" }, 401);
    if (path === "/inbox/conversations" && request.method() === "GET")
      return json({
        items: mode === "conversation" ? [conversation] : [],
        hasMore: false,
      });
    if (path === "/inbox/conversations" && request.method() === "POST") {
      openCalls++;
      if (mode === "api-own-shop")
        return json(
          { code: "INBOX_OWN_SHOP", message: "Đây là gian hàng của bạn." },
          403,
        );
      if (mode === "unavailable")
        return json(
          {
            code: "INBOX_SHOP_UNAVAILABLE",
            message: "Gian hàng không còn khả dụng.",
          },
          404,
        );
      if (mode === "slow-open") {
        await new Promise((resolve) => {
          releaseOpen = resolve;
        });
        return json(conversation);
      }
      if (mode === "temporary-open" && failOpen)
        return json({ message: "Kết nối mở hội thoại tạm gián đoạn." }, 503);
      mode = "conversation";
      return json(conversation);
    }
    if (path === "/inbox/notifications/unread") {
      countCalls++;
      return json({ unread });
    }
    if (path === "/inbox/notifications") {
      listCalls++;
      return json({
        items: unread ? [{
          id: room,
          title: "Thông báo mẫu",
          body: "Cập nhật đơn hàng",
          createdAt: now,
          readAt: null,
        }] : [],
        hasMore: false,
        unread,
        through: now,
      });
    }
    if (request.method() === "PATCH" && path.startsWith("/inbox/notifications/")) {
      unread = path === "/inbox/notifications/read" ? 0 : unread - 1;
      return json({ ok: true });
    }
    if (
      path === `/inbox/conversations/${room}/messages` &&
      request.method() === "GET"
    )
      return json({ conversation, items: sent, hasMore: false });
    if (
      path === `/inbox/conversations/${room}/messages` &&
      request.method() === "POST"
    ) {
      const body = request.postDataJSON();
      sentKeys.push(body.clientKey);
      if (failSend)
        return json(
          { message: "Kết nối kiểm thử bị gián đoạn. Hãy thử lại." },
          503,
        );
      const m = {
        id: crypto.randomUUID(),
        body: body.body,
        mine: true,
        sentAt: now,
        sequence: sent.length + 1,
      };
      sent.push(m);
      return json(m);
    }
    if (request.method() === "PATCH" && path.endsWith("/read"))
      return json({ ok: true });
    return json({ message: "Unexpected test request" }, 404);
  });
  const page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page };
}
try {
  const guest = await context(false);
  const bellSelector = '.quick a[href="/messages?tab=notifications"]';
  await guest.page.goto(base + "/products");
  await guest.page.locator(bellSelector).click();
  await guest.page
    .getByRole("heading", { name: "Đăng nhập để xem tin nhắn và thông báo" })
    .waitFor();
  assert.equal(await guest.page.getByPlaceholder("Nhập tin nhắn…").count(), 0);
  assert.equal(countCalls, 0);
  assert.equal(listCalls, 0);
  await guest.ctx.close();

  unread = 3;
  const buyer = await context(true);
  const bell = buyer.page.locator(bellSelector);
  buyer.page.setDefaultTimeout(12000);
  await buyer.page.goto(base + "/products");
  await bell.getByText("3", { exact: true }).waitFor();
  assert.equal(await bell.getAttribute("aria-label"), "Thông báo chưa đọc: 3");
  assert.equal(listCalls, 0);
  for (const width of [1280, 1024, 768, 390, 320]) {
    await buyer.page.setViewportSize({ width, height: 844 });
    assert.ok(await bell.isVisible());
    assert.ok(await bell.locator("b").isVisible());
    assert.ok(await buyer.page.locator(".topbar").evaluate(
      (bar) => bar.scrollWidth <= bar.clientWidth + 1,
    ), "Header overflow at " + width);
  }
  unread = 101;
  await buyer.page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await bell.getByText("99+", { exact: true }).waitFor();
  assert.equal(await bell.getAttribute("aria-label"), "Thông báo chưa đọc: 101");
  unread = 2;
  const before = countCalls;
  await bell.click();
  await bell.getByText("2", { exact: true }).waitFor();
  await buyer.page.locator(".pt-notice").first().click();
  await bell.getByText("1", { exact: true }).waitFor();
  await buyer.page.getByRole("button", { name: "Đánh dấu đã đọc tất cả" }).click();
  await bell.locator("b").waitFor({ state: "detached" });
  assert.equal(await bell.getAttribute("aria-label"), "Thông báo");
  assert.equal(countCalls, before, "No duplicate unread polling inside Inbox");
  unread = 6;
  for (const path of ["/", "/academy", "/community", "/business"]) {
    await buyer.page.goto(base + path);
    await bell.getByText("6", { exact: true }).waitFor();
    for (const width of [320, 390, 1024, 1280]) {
      await buyer.page.setViewportSize({ width, height: 844 });
      assert.ok(await bell.isVisible(), path);
      const rect = await bell.boundingBox();
      assert.ok(rect && rect.x + rect.width <= width, path + " bell off screen");
    }
    if (process.env.NOTICE_SHOTS)
      await buyer.page.locator(".mast .topbar").screenshot({
        path: process.env.NOTICE_SHOTS + "/" + (path.slice(1) || "home") + "-bell.png",
        animations: "disabled",
      });
  }
  unread = 0;
  await buyer.ctx.close();
  console.log("Notification badge passed guest, mobile, focus, inbox, single and bulk read");

  mode = "own-shop";
  const owner = await context(true);
  await owner.page.goto(base + "/messages?shopId=" + shop);
  await owner.page
    .getByRole("heading", { name: "Đây là gian hàng của bạn", exact: true })
    .waitFor();
  assert.equal(
    openCalls,
    0,
    "Verified owner must not POST a self-conversation",
  );
  assert.equal(await owner.page.locator(".pt-cloud-error").count(), 0);
  assert.equal(
    await owner.page
      .getByRole("button", { name: "Thử lại", exact: true })
      .count(),
    0,
  );
  await owner.page.setViewportSize({ width: 390, height: 844 });
  await owner.page.evaluate(
    () => (document.documentElement.style.fontSize = "200%"),
  );
  assert.equal(
    await owner.page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
  );
  await owner.page
    .getByRole("button", { name: "Mở hộp thư", exact: true })
    .click();
  await owner.page
    .getByRole("heading", { name: "Chưa có cuộc trò chuyện", exact: true })
    .waitFor();
  await owner.ctx.close();

  mode = "api-own-shop";
  const rejected = await context(true);
  await rejected.page.goto(base + "/messages?shopId=" + shop);
  await rejected.page
    .getByRole("heading", { name: "Đây là gian hàng của bạn", exact: true })
    .waitFor();
  assert.equal(await rejected.page.locator(".pt-cloud-error").count(), 0);
  assert.equal(
    await rejected.page
      .getByRole("button", { name: "Thử lại", exact: true })
      .count(),
    0,
  );
  mode = "unavailable";
  await rejected.page.goto(base + "/messages?shopId=" + shop);
  await rejected.page
    .getByRole("heading", {
      name: "Gian hàng chưa sẵn sàng nhận tin nhắn",
      exact: true,
    })
    .waitFor();
  assert.equal(await rejected.page.locator(".pt-cloud-error").count(), 0);
  mode = "temporary-open";
  await rejected.page.goto(base + "/messages?shopId=" + shop);
  await rejected.page
    .getByRole("alert")
    .filter({ hasText: "Kết nối mở hội thoại" })
    .waitFor();
  failOpen = false;
  await rejected.page
    .getByRole("button", { name: "Thử lại", exact: true })
    .click();
  await rejected.page
    .getByRole("heading", { name: conversation.name, exact: true })
    .waitFor();

  mode = "slow-open";
  await rejected.page.goto(base + "/messages?shopId=" + shop);
  await rejected.page
    .getByText("Đang mở cuộc trò chuyện…", { exact: true })
    .waitFor();
  await rejected.page.waitForResponse(
    (r) => new URL(r.url()).pathname === "/api/backend/inbox/notifications",
  );
  assert.equal(typeof releaseOpen, "function");
  await rejected.page
    .getByRole("button", { name: "Thông báo", exact: true })
    .click();
  await rejected.page
    .getByRole("heading", { name: "Bạn chưa có thông báo" })
    .waitFor();
  releaseOpen();
  await rejected.page
    .getByRole("button", { name: "Tin nhắn", exact: true })
    .click();
  await rejected.page
    .getByRole("heading", { name: "Chưa có cuộc trò chuyện", exact: true })
    .waitFor();
  assert.equal(
    await rejected.page
      .getByText("Đang mở cuộc trò chuyện…", { exact: true })
      .count(),
    0,
  );
  await rejected.ctx.close();
  mode = "empty";
  const { ctx, page } = await context(true);
  await page.goto(base + "/messages");
  await page
    .getByRole("heading", { name: "Chưa có cuộc trò chuyện", exact: true })
    .waitFor();
  assert.equal(await page.getByText("Nhà Mây", { exact: true }).count(), 0);
  assert.equal(
    await page.evaluate(() => localStorage.getItem("enab-inbox-v1")),
    null,
  );
  await page.getByRole("button", { name: "Thông báo", exact: true }).click();
  await page.getByRole("heading", { name: "Bạn chưa có thông báo" }).waitFor();
  assert.equal(
    await page.getByText("Đơn hàng đã được xác nhận", { exact: true }).count(),
    0,
  );
  mode = "conversation";
  await page.goto(base + "/messages");
  await page
    .getByRole("heading", { name: conversation.name, exact: true })
    .waitFor();
  const draft = page.getByRole("textbox", { name: "Tin nhắn của bạn" });
  await draft.fill("Nội dung kiểm thử UI");
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await page
    .getByRole("alert")
    .filter({ hasText: "Kết nối kiểm thử" })
    .waitFor();
  assert.equal(await draft.inputValue(), "Nội dung kiểm thử UI");
  failSend = false;
  await page.getByRole("button", { name: "Gửi", exact: true }).click();
  await page.getByText("Nội dung kiểm thử UI", { exact: true }).waitFor();
  assert.equal(await draft.inputValue(), "");
  assert.equal(sentKeys.length, 2);
  assert.equal(sentKeys[0], sentKeys[1]);
  await page.setViewportSize({ width: 390, height: 844 });
  await page
    .getByRole("button", { name: new RegExp(conversation.name) })
    .click();
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth > innerWidth,
  );
  assert.equal(overflow, false, "Mobile layout must not overflow horizontally");
  await page
    .getByRole("button", { name: "Danh sách hội thoại", exact: true })
    .click();
  await page
    .getByRole("button", { name: new RegExp(conversation.name) })
    .click();
  await draft.waitFor({ state: "visible" });
  await page.evaluate(() => (document.documentElement.style.fontSize = "200%"));
  assert.equal(
    await page.evaluate(
      () => document.documentElement.scrollWidth > innerWidth,
    ),
    false,
    "200% text must not cause horizontal overflow",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed isolated UI checks: own-shop link avoids POST/retry, API owner rejection, unavailable shop, temporary open retry, cancelled-open spinner reset, guest gate, real empty states, no demo history, failed-send draft retention, stable retry key, confirmed-send refresh, mobile navigation, 200% text. All backend/Auth traffic mocked; cloud UAT not claimed.",
  );
  await ctx.close();
} finally {
  await browser.close();
}
