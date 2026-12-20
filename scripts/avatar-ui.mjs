// Loopback production bundle, synthetic sessions/API/Storage only; no cloud writes.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { chromium } from "playwright";
const require = createRequire(
  new URL("../apps/api/package.json", import.meta.url),
);
const env = require("dotenv").parse(
  readFileSync(new URL("../apps/web/.env.local", import.meta.url)),
);
const sharp = require("sharp");
const ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = process.env.AVATAR_UI_BASE ?? "http://127.0.0.1:3023";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const now = new Date().toISOString();
function fixtureSession(n) {
  const user = {
    id: id(n),
    email: `avatar-${n}@example.invalid`,
    aud: "authenticated",
    role: "authenticated",
    email_confirmed_at: now,
    created_at: now,
    app_metadata: { provider: "email", providers: ["email"] },
    user_metadata: {},
    identities: [],
  };
  const access_token =
    [
      { alg: "HS256", typ: "JWT" },
      {
        sub: user.id,
        exp: Math.floor(Date.now() / 1000) + 3600,
        aud: "authenticated",
      },
    ]
      .map((x) => Buffer.from(JSON.stringify(x)).toString("base64url"))
      .join(".") + ".synthetic-only";
  return {
    access_token,
    refresh_token: "synthetic-only",
    expires_in: 3600,
    expires_at: Math.floor(Date.now() / 1000) + 3600,
    token_type: "bearer",
    user,
  };
}
let actor = 1,
  avatarUrl = null,
  writes = 0,
  rejectUpload = false,
  broken = false,
  revision = 1;
const errors = [],
  cases = [];
const jpeg = await sharp({
  create: { width: 500, height: 300, channels: 3, background: "#005951" },
})
  .jpeg()
  .toBuffer();
const webp = await sharp(jpeg)
  .resize(256, 256, { fit: "cover" })
  .webp()
  .toBuffer();
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    serviceWorkers: "block",
  });
  await context.addInitScript(
    ({ key, session }) => {
      if (!localStorage.getItem("avatar-fixture-initialized")) {
        localStorage.setItem("avatar-fixture-initialized", "yes");
        localStorage.setItem(key, JSON.stringify(session));
      }
    },
    { key: `sb-${ref}-auth-token`, session: fixtureSession(1) },
  );
  await context.route("**/*.supabase.co/**", async (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes("/storage/v1/object/public/account-avatars/"))
      return route.fulfill({
        status: broken ? 404 : 200,
        contentType: "image/webp",
        body: broken ? Buffer.alloc(0) : webp,
      });
    if (url.pathname === "/auth/v1/logout")
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: "{}",
      });
    if (url.pathname === "/auth/v1/token") {
      actor = 2;
      avatarUrl = null;
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(fixtureSession(2)),
      });
    }
    return route.abort();
  });
  await context.route("**/api/backend/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.slice("/api/backend".length);
    const json = (x, status = 200) =>
      route
        .fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(x),
        })
        .catch(() => {});
    if (path === "/auth/me")
      return json({
        id: id(10 + actor),
        email: fixtureSession(actor).user.email,
        displayName: `Người kiểm thử ${actor}`,
        avatarUrl,
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "/products") return json([]);
    if (path === "/commerce/cart")
      return json({
        ownerId: id(10 + actor),
        id: id(50),
        revision: 1,
        lines: [],
        selectedSubtotal: 0,
      });
    if (path === "/account")
      return json({
        profile: {
          id: id(10 + actor),
          displayName: `Người kiểm thử ${actor}`,
          email: fixtureSession(actor).user.email,
          avatarUrl,
          pendingEmail: null,
          phone: null,
          emailVerifiedAt: now,
          phoneVerifiedAt: null,
          status: "active",
          locale: "vi-VN",
          timeZone: "Asia/Ho_Chi_Minh",
          createdAt: now,
          updatedAt: now,
          lastLoginAt: now,
        },
        addresses: [],
        paymentMethods: [],
        availablePayments: ["cod"],
        paymentChoice: "cod",
        accessibility: {
          fontScale: 100,
          contrast: false,
          reducedMotion: false,
        },
        notifications: [],
        consent: null,
        policy: null,
      });
    if (path === "/account/avatar") {
      writes++;
      await new Promise((r) => setTimeout(r, 200));
      if (req.method() === "POST") {
        const body = req.postDataJSON();
        assert.deepEqual(Object.keys(body).sort(), ["dataBase64", "mimeType"]);
        if (rejectUpload)
          return json(
            { message: "Ảnh không hợp lệ trên máy chủ fixture." },
            400,
          );
        avatarUrl = `${env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/account-avatars/${id(actor)}/avatar.webp?v=${++revision}`;
      } else {
        assert.equal(req.method(), "DELETE");
        avatarUrl = null;
      }
      return json({ avatarUrl });
    }
    return json({ message: "Undefined fixture route" }, 404);
  });
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  const check = async (name, work) => {
    await work();
    cases.push(name);
  };
  const menu = page.locator(".quick a[aria-label='Tài khoản']");
  await page.goto(base + "/profile", { waitUntil: "domcontentloaded" });
  const editor = page.getByRole("group", { name: "Ảnh đại diện" });
  await editor.waitFor();
  const file = editor.locator("input[type=file]");
  const pick = () =>
    file.setInputFiles({
      name: "avatar-fixture.jpg",
      mimeType: "image/jpeg",
      buffer: jpeg,
    });
  await check("unset avatar retains menu account icon", async () => {
    await menu.locator("svg").waitFor();
    assert.equal(await menu.locator("img").count(), 0);
  });
  await check("invalid file and oversize rejected before API", async () => {
    await file.setInputFiles({
      name: "bad.svg",
      mimeType: "image/svg+xml",
      buffer: Buffer.from("<svg/>"),
    });
    await editor.getByRole("alert").filter({ hasText: "Chọn ảnh" }).waitFor();
    await file.setInputFiles({
      name: "large.png",
      mimeType: "image/png",
      buffer: Buffer.alloc(2 * 1024 * 1024 + 1),
    });
    await editor.getByRole("alert").filter({ hasText: "2 MB" }).waitFor();
    assert.equal(writes, 0);
  });
  await check(
    "preview is local until explicit save; double click sends once",
    async () => {
      await page
        .getByLabel("Tên hiển thị", { exact: true })
        .fill("Tên nhập chưa lưu");
      await pick();
      await editor.locator("img").waitFor();
      assert.equal(writes, 0);
      assert.equal(await menu.locator("img").count(), 0);
      await editor
        .getByRole("button", { name: "Lưu ảnh", exact: true })
        .evaluate((b) => {
          b.click();
          b.click();
        });
      await editor
        .getByRole("status")
        .filter({ hasText: "Đã lưu ảnh" })
        .waitFor();
      await menu.locator("img").waitFor();
      assert.equal(writes, 1);
      assert.equal(
        await page.getByLabel("Tên hiển thị", { exact: true }).inputValue(),
        "Tên nhập chưa lưu",
      );
    },
  );
  await check("saved avatar survives reload", async () => {
    await page.reload();
    await menu.locator("img").waitFor();
    await editor.waitFor();
    assert.equal(await menu.locator("img").getAttribute("src"), avatarUrl);
  });
  await check(
    "server error preserves saved avatar and selected retry",
    async () => {
      const old = avatarUrl;
      rejectUpload = true;
      await pick();
      await editor
        .getByRole("button", { name: "Lưu ảnh", exact: true })
        .click();
      await editor
        .getByRole("alert")
        .filter({ hasText: "máy chủ fixture" })
        .waitFor();
      assert.equal(await menu.locator("img").getAttribute("src"), old);
      rejectUpload = false;
      await editor
        .getByRole("button", { name: "Lưu ảnh", exact: true })
        .click();
      await editor
        .getByRole("status")
        .filter({ hasText: "Đã lưu ảnh" })
        .waitFor();
      assert.notEqual(avatarUrl, old);
    },
  );
  await check(
    "mobile and 200 percent layout preserve avatar and controls",
    async () => {
      await page.setViewportSize({ width: 390, height: 844 });
      await page.evaluate(
        () => (document.documentElement.style.fontSize = "200%"),
      );
      await page.locator(".bottomnav a[aria-label='Tài khoản'] img").waitFor();
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
      await page.screenshot({
        path: new URL(
          "../tools/avatar-profile-mobile.png",
          new URL("../", import.meta.url),
        ).pathname.replace(/^\/(\w:)/, "$1"),
        fullPage: true,
      });
      await page.evaluate(() => (document.documentElement.style.fontSize = ""));
      await page.setViewportSize({ width: 1440, height: 1100 });
    },
  );
  await check("image load error falls back to account icon", async () => {
    broken = true;
    avatarUrl = avatarUrl.replace(/v=\d+/, `v=${++revision}`);
    await page.reload();
    await editor.waitFor();
    await menu.locator("svg").waitFor();
    broken = false;
  });
  await check(
    "remove avatar restores icon immediately and after reload",
    async () => {
      await editor
        .getByRole("button", { name: "Xóa ảnh", exact: true })
        .click();
      await editor
        .getByRole("status")
        .filter({ hasText: "Đã xóa ảnh" })
        .waitFor();
      await menu.locator("svg").waitFor();
      assert.equal(avatarUrl, null);
      await page.reload();
      await editor.waitFor();
      await menu.locator("svg").waitFor();
    },
  );
  await check(
    "logout and next account do not retain previous avatar",
    async () => {
      await pick();
      await editor
        .getByRole("button", { name: "Lưu ảnh", exact: true })
        .click();
      await editor
        .getByRole("status")
        .filter({ hasText: "Đã lưu ảnh" })
        .waitFor();
      await menu.locator("img").waitFor();
      await menu.click();
      await page
        .getByRole("button", { name: "Đăng xuất", exact: true })
        .click();
      await page.locator("input[type=email]").waitFor();
      await menu.locator("svg").waitFor();
      await page.locator("input[type=email]").fill("avatar-2@example.invalid");
      await page
        .locator("input[type=password]")
        .fill("SyntheticAvatarOnly!123");
      await page
        .getByRole("button", { name: "Đăng nhập", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "Tài khoản của tôi", exact: true })
        .waitFor();
      await menu.locator("svg").waitFor();
      assert.equal(await menu.locator("img").count(), 0);
      assert.equal(actor, 2);
    },
  );
  assert.deepEqual(errors, []);
  const result = {
    kind: "synthetic-loopback-only",
    base,
    cases,
    pageErrors: errors,
    cloudWrites: 0,
    passed: true,
  };
  writeFileSync(
    new URL("../reviews/2026-12-20-avatar-ui.json", import.meta.url),
    JSON.stringify(result, null, 2) + "\n",
  );
  console.log(JSON.stringify(result));
} finally {
  await browser.close();
}
