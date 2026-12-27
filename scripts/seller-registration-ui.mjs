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
const base = process.env.SELLER_REGISTRATION_UI_BASE ?? "http://127.0.0.1:3021";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  actor = id(1),
  now = new Date().toISOString();
const user = {
  id: actor,
  aud: "authenticated",
  role: "authenticated",
  email: "seller-fixture@example.invalid",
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
  process.env.SELLER_REGISTRATION_UI_OUT ?? "../../tools/seller-registration/",
  import.meta.url,
);
mkdirSync(out, { recursive: true });
const caps = {
  shops: [],
  reviewShops: [],
  applicationReview: false,
  productReview: false,
  priorityReview: false,
  contentModerate: false,
  supportManage: false,
  payoutConfigured: false,
};
const browser = await chromium.launch({ channel: "chrome", headless: true });
let qaPage;
const errors = [],
  unexpected = [],
  checks = [];
const ok = (s) => {
  checks.push(s);
  console.log("PASS " + s);
};
let apps = [],
  files = [],
  posts = 0,
  patches = 0,
  submits = 0,
  failSave = 0,
  resume = null;
const categories = [{ name: "Thủ công" }, { name: "Thời trang" }];
const fixture = (type = "individual", status = "draft", appId = id(31)) => ({
  id: appId,
  code:
    "SEL-202612-" +
    String(parseInt(appId.split("-").at(-1), 10)).padStart(6, "0"),
  created_at: "2026-12-01T01:00:00.000Z",
  updated_at: "2026-12-02T02:00:00.000Z",
  seller_id: actor,
  seller_type: type,
  status,
  revision: 1,
  details: {
    sellerType: type,
    name: "Gian hàng QA",
    description: "",
    representative: "",
    registration: "",
    scope: "",
    expires: "",
    priority: false,
    representedType: "individual",
    representedEmail: "",
    contact: {
      fullName: "Người bán QA",
      birthDate: "1995-01-02",
      phone: "0900000000",
      email: user.email,
      address: "Địa chỉ riêng QA",
    },
    business: {
      productTypes: "Sản phẩm thủ công QA",
      categories: ["Thủ công"],
      hasSoldBefore: false,
      channels: [],
      otherChannel: "",
    },
    editorStep: 1,
  },
});
async function context(auth = true) {
  const ctx = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
  });
  if (auth)
    await ctx.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${ref}-auth-token`, session },
    );
  await ctx.route("**/*.supabase.co/**", (r) => r.abort());
  await ctx.route("**/api/backend/**", async (route) => {
    const req = route.request(),
      p = new URL(req.url()).pathname.slice("/api/backend".length),
      method = req.method(),
      body = req.postData() ? req.postDataJSON() : {};
    const json = (v, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(v),
      });
    if (p === "/products" || p === "/workspace/preferences/favorites")
      return json([]);
    if (p === "/seller-tools/preferences") return json({ simple: false });
    if (p === "/seller-tools/header" && method === "GET")
      return json({ logo: null, notices: 0, status: "active" });
    if (p === "/commerce/cart")
      return json({
        id: id(7),
        ownerId: actor,
        revision: 1,
        lines: [],
        selectedSubtotal: 0,
      });
    if (p === "/auth/me")
      return json({
        id: actor,
        email: user.email,
        displayName: "Người bán QA",
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (p === "/account")
      return json({
        profile: {
          id: actor,
          displayName: "Người bán QA",
          email: user.email,
          phone: "0900000000",
          status: "active",
        },
        addresses: [
          {
            id: id(9),
            isDefault: true,
            detail: "Số 1 đường QA",
            ward: "Phường QA",
            city: "Thành phố QA",
          },
        ],
        paymentMethods: [],
        notifications: [],
        consent: null,
        policy: null,
        accessibility: { fontScale: 100, contrast: false, reducedMotion: true },
      });
    if (p === "/workspace/capabilities") return json(caps);
    if (p === "/workspace/bootstrap")
      return json({
        applications: apps,
        submissions: [],
        drafts: [],
        published: [],
        profile: null,
        status: { status: "none" },
        categories,
        payout: null,
        ops: null,
      });
    if (p === "/workspace/policies" || p === "/workspace/policies/acceptances")
      return json([]);
    if (p === "/workspace/seller-applications" && method === "POST") {
      posts++;
      if (resume) {
        apps = [resume];
        return json({ ...resume, resumed: true });
      }
      const { requestKey, ...details } = body,
        a = { ...fixture(body.sellerType, "draft", id(30 + posts)), details };
      apps.push(a);
      return json(a);
    }
    const m = p.match(/^\/workspace\/seller-applications\/([^/]+)(?:\/(.*))?$/);
    if (m) {
      const a = apps.find((a) => a.id === m[1]);
      if (!a) return json({ message: "Not found" }, 404);
      if (!m[2] && method === "PATCH") {
        patches++;
        if (failSave) {
          const status = failSave;
          failSave = 0;
          return json(
            {
              message:
                status === 409
                  ? "Hồ sơ đã đổi ở tab khác. Tải bản mới."
                  : "Chưa lưu được. Thử lại.",
            },
            status,
          );
        }
        const { revision, ...details } = body;
        a.details = details;
        a.seller_type = details.sellerType;
        a.revision++;
        a.updated_at = new Date().toISOString();
        return json(a);
      }
      if (m[2] === "evidence") {
        if (method === "POST") {
          files.push({
            id: id(100 + files.length),
            purpose: body.purpose,
            filename: body.filename,
            current: true,
          });
          return json({});
        }
        return json(files);
      }
      if (m[2] === "events") return json([]);
      if (m[2] === "submit") {
        submits++;
        a.status = "pending";
        a.revision++;
        a.updated_at = new Date().toISOString();
        return json(a);
      }
      if (m[2] === "appeal") {
        a.status = "appealed";
        a.revision++;
        a.updated_at = new Date().toISOString();
        return json(a);
      }
    }
    unexpected.push(method + " " + p);
    return json({ message: "Unmocked isolated QA" }, 404);
  });
  const page = await ctx.newPage();
  qaPage = page;
  page.setDefaultTimeout(12000);
  page.on("pageerror", (e) => errors.push(e.message));
  return { ctx, page };
}
const visible = async (locator) => {
  await locator.waitFor({ state: "visible" });
};
const wizard = (page) =>
  page.locator('section[aria-labelledby="seller-registration-title"]');
const btn = (page, s) =>
  wizard(page).getByRole("button", { name: s, exact: true });
const save = async (page) => {
  const n = patches + posts;
  await btn(page, "Lưu bản nháp").click();
  await page.waitForFunction(
    () =>
      document
        .querySelector('[role="status"]')
        ?.textContent?.includes("Đã lưu") ||
      Array.from(document.querySelectorAll('[role="status"]')).some((e) =>
        e.textContent.includes("Đã lưu"),
      ),
  );
  assert.ok(patches + posts > n);
};
try {
  let { ctx, page } = await context(false);
  await page.goto(base + "/sell?application=" + id(31) + "&step=2");
  await visible(
    page.getByRole("heading", { name: "Trước khi đăng ký bán hàng" }),
  );
  await visible(page.getByText("Quyền lợi", { exact: true }));
  const href = await page
    .getByRole("link", { name: "Đăng nhập để tiếp tục đăng ký bán" })
    .getAttribute("href");
  const next = new URL(href, base).searchParams.get("next");
  assert.ok(next.includes("section=onboarding") && next.includes(id(31)));
  assert.equal(posts, 0);
  ok(
    "Guest sees eligibility, checklist and policies before login; validated return; no automatic write",
  );
  await page.goto(base + "/seller");
  await page.waitForURL(/view=signin/);
  ok("Existing seller entry still requires sign-in");
  await ctx.close();
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await page
    .getByRole("button", { name: "Bắt đầu đăng ký bán hàng", exact: true })
    .click();
  await visible(wizard(page));
  assert.equal(
    await page.getByLabel("Họ và tên", { exact: true }).inputValue(),
    "Người bán QA",
  );
  assert.ok(
    (
      await page.getByLabel("Địa chỉ liên hệ", { exact: true }).inputValue()
    ).includes("Phường QA"),
  );
  await save(page);
  assert.equal(posts, 1);
  assert.equal(apps[0].details.contact.birthDate, "");
  await btn(page, "Lưu và tiếp tục").click();
  await visible(wizard(page).getByRole("alert"));
  assert.equal(patches, 0);
  ok(
    "Account prefill; partial draft allowed; incomplete contact blocks continuation",
  );
  await page.getByLabel(/^Ngày sinh/).fill("1995-01-02");
  await btn(page, "Lưu và tiếp tục").click();
  await visible(page.getByLabel(/^Loại sản phẩm dự định bán/));
  assert.equal(posts, 1);
  assert.equal(apps[0].details.editorStep, 2);
  await page
    .getByLabel(/^Loại sản phẩm dự định bán/)
    .fill("Túi đan và sản phẩm QA");
  await page.getByLabel("Thủ công", { exact: true }).check();
  await page.getByLabel(/^Bạn đã từng bán hàng chưa/).selectOption("false");
  assert.equal(
    await page
      .getByRole("group", { name: "Kênh bạn đã bán hàng", exact: true })
      .count(),
    0,
  );
  await save(page);
  await page.reload();
  await visible(page.getByLabel(/^Loại sản phẩm dự định bán/));
  assert.equal(
    await page.getByLabel(/^Loại sản phẩm dự định bán/).inputValue(),
    "Túi đan và sản phẩm QA",
  );
  ok(
    "Draft reload restores saved step, subject and business answers without creating duplicate",
  );
  await page.getByLabel(/^Bạn đã từng bán hàng chưa/).selectOption("true");
  await page.getByLabel("Kênh khác", { exact: true }).check();
  await page
    .getByLabel("Mô tả kênh bán khác", { exact: true })
    .fill("Kênh QA riêng");
  failSave = 503;
  await btn(page, "Lưu bản nháp").click();
  await visible(wizard(page).getByRole("alert"));
  assert.equal(
    await page.getByLabel("Mô tả kênh bán khác", { exact: true }).inputValue(),
    "Kênh QA riêng",
  );
  await save(page);
  assert.equal(apps[0].details.business.otherChannel, "Kênh QA riêng");
  ok(
    "Conditional sales channels persist; network error retains input and same draft",
  );
  failSave = 409;
  await btn(page, "Lưu bản nháp").click();
  await visible(
    page.getByRole("button", { name: "Tải bản hồ sơ mới nhất", exact: true }),
  );
  assert.equal(
    await page.getByLabel("Mô tả kênh bán khác", { exact: true }).inputValue(),
    "Kênh QA riêng",
  );
  await page
    .getByRole("button", { name: "Tải bản hồ sơ mới nhất", exact: true })
    .click();
  await page
    .getByRole("button", { name: "Tải bản hồ sơ mới nhất", exact: true })
    .waitFor({ state: "hidden" });
  ok(
    "Concurrent revision conflict preserves input with explicit reload action",
  );
  await page.getByLabel(/^Bạn đã từng bán hàng chưa/).selectOption("false");
  await btn(page, "Lưu và tiếp tục").click();
  await visible(
    page.getByRole("heading", { name: "Tài liệu hồ sơ", exact: true }),
  );
  const options = await page
    .getByLabel(/^Loại bằng chứng/)
    .locator("option")
    .allTextContents();
  assert.deepEqual(options, ["Danh tính và quyền bán"]);
  await page.getByLabel("Thêm tệp ảnh hoặc PDF (tối đa 2 MB)").setInputFiles({
    name: "qa-identity.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.4\nQA synthetic\n%%EOF"),
  });
  await visible(
    page.getByRole("button", { name: "qa-identity.pdf", exact: true }),
  );
  await btn(page, "Lưu và tiếp tục").click();
  await visible(btn(page, "Gửi hồ sơ để duyệt"));
  await page.screenshot({
    path: new URL("desktop-review.png", out).pathname.replace(
      /^\/([A-Za-z]:)/,
      "$1",
    ),
    fullPage: true,
  });
  await btn(page, "Gửi hồ sơ để duyệt").click();
  await visible(
    page.getByRole("button", { name: "Theo dõi hồ sơ", exact: true }),
  );
  assert.equal(submits, 1);
  assert.equal(apps[0].status, "pending");
  assert.deepEqual(apps[0].details.business.channels, []);
  ok(
    "A has only applicable evidence; review/submit once; pending goes to tracking",
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Bắt đầu đăng ký bán hàng" })
      .count(),
    0,
  );
  assert.equal(
    await page.getByRole("button", { name: "Đăng ký chủ thể khác" }).count(),
    0,
  );
  assert.equal(posts, 1);
  ok("An existing application blocks second registrations");
  await ctx.close();
  // Start with an empty account in a separate browser context.
  apps = [];
  files = [];
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await page.getByRole("button", { name: "Bắt đầu đăng ký bán hàng" }).click();
  await page.getByLabel("B. Người đại diện hợp pháp", { exact: true }).check();
  assert.equal(await page.getByLabel(/^Ngày sinh/).count(), 0);
  await page
    .getByLabel("Email cá nhân được đại diện", { exact: true })
    .fill("principal@example.invalid");
  await page.getByLabel("C. Tổ chức/doanh nghiệp", { exact: true }).check();
  await page
    .getByLabel("Mã đăng ký/mã số thuế tổ chức", { exact: true })
    .fill("QA-010-22");
  await save(page);
  assert.equal(posts, 2);
  assert.equal(apps.length, 1);
  assert.equal(apps[0].seller_type, "organization");
  assert.equal(apps[0].details.representedEmail, "");
  assert.equal(apps[0].details.contact.birthDate, "");
  await page.waitForFunction(
    () =>
      document.querySelectorAll('input[name="seller-subject"]:disabled')
        .length === 3,
  );
  ok(
    "Unsaved role changes clear private answers and the first save locks the role",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({
    path: new URL("mobile-form.png", out).pathname.replace(
      /^\/([A-Za-z]:)/,
      "$1",
    ),
    fullPage: true,
  });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.setViewportSize({ width: 320, height: 800 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.addStyleTag({ content: "html{font-size:200% !important}" });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  ok("390px/320px layouts and 200% text have no horizontal overflow");
  const privateKeys = await page.evaluate(() =>
    Object.entries(localStorage)
      .filter(([k]) => !k.startsWith("sb-"))
      .map(([k, v]) => [k, v]),
  );
  assert.ok(!JSON.stringify(privateKeys).includes("1995-01-02"));
  ok("No questionnaire DOB persisted in browser storage");
  await ctx.close();
  // Read each existing state using a fresh isolated context.
  apps = [fixture("individual", "needs_info")];
  apps[0].decision_reason = "Bổ sung giấy tờ đúng chủ thể";
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await page
    .getByRole("button", { name: "Bổ sung hồ sơ", exact: true })
    .click();
  await visible(page.getByLabel(/^Ngày sinh/));
  assert.equal(await page.getByLabel(/^Ngày sinh/).inputValue(), "1995-01-02");
  ok("Needs-info resumes stored private fields and reviewer reason");
  await ctx.close();
  apps = [{ ...fixture("individual", "approved"), shop_id: id(71) }];
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await visible(
    page.getByRole("link", { name: "Liên hệ hỗ trợ mở đúng gian hàng" }),
  );
  await ctx.close();
  caps.shops = [
    {
      id: id(71),
      applicationId: apps[0].id,
      name: "Gian hàng QA",
      subjectType: "individual",
      status: "active",
    },
  ];
  ({ ctx, page } = await context());
  await page.goto(
    base + "/seller?section=onboarding&panel=flow&shopId=" + id(71),
  );
  const approved = page.locator(".seller-registration-status a");
  await visible(approved);
  assert.equal(
    await approved.getAttribute("href"),
    "/seller?section=overview&shopId=" + id(71),
  );
  ok("Approved CTA points to its exact shop");
  await ctx.close();
  caps.shops = [];
  apps = [];
  resume = fixture("individual", "draft");
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await page
    .getByRole("button", { name: "Bắt đầu đăng ký bán hàng", exact: true })
    .click();
  await btn(page, "Lưu bản nháp").click();
  await visible(
    page.getByText("Đã mở lại bản nháp hiện có của tài khoản.", {
      exact: true,
    }),
  );
  assert.equal(apps.length, 1);
  ok("Create response that resumes existing subject opens canonical draft");
  const cards = page.locator(".seller-registration-status");
  assert.ok(await cards.count());
  const cardText = await cards.first().innerText();
  assert.match(cardText, /SEL-[0-9]{6}-[0-9]{6}/);
  assert.ok(!cardText.includes(apps[0].id) && !cardText.includes("Bản 1"));
  for (const label of ["Loại chủ thể", "Ngày tạo", "Cập nhật gần nhất"])
    assert.ok(cardText.includes(label));
  ok(
    "Application list shows stable business code, subject and timestamps without UUID or revision",
  );
  await ctx.close();
  apps = [
    "draft",
    "pending",
    "needs_info",
    "approved",
    "rejected",
    "appealed",
  ].map((status, i) => ({
    ...fixture("organization", status, id(80 + i)),
    shop_id: status === "approved" ? id(71) : null,
  }));
  resume = null;
  ({ ctx, page } = await context());
  await page.goto(base + "/sell");
  await page.waitForFunction(
    () => document.querySelectorAll(".seller-registration-status").length === 6,
  );
  const colors = await page
    .locator(".seller-application-badge")
    .evaluateAll((elements) =>
      elements.map((e) => getComputedStyle(e).backgroundColor),
    );
  assert.equal(new Set(colors).size, 6);
  const audit = await new AxeBuilder({ page })
    .include(".seller-registration-status")
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  assert.deepEqual(
    audit.violations.map((x) => ({ id: x.id, impact: x.impact })),
    [],
  );
  await page.screenshot({
    path: fileURLToPath(new URL("application-list-desktop.png", out)),
    fullPage: true,
  });
  await page.setViewportSize({ width: 390, height: 844 });
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  await page.screenshot({
    path: fileURLToPath(new URL("application-list-mobile.png", out)),
    fullPage: true,
  });
  ok(
    "Six application statuses have distinct readable badges; list metadata passes targeted axe and mobile layout",
  );
  console.log(JSON.stringify({ errors, unexpected }));
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
  console.log(
    JSON.stringify(
      {
        sellerRegistrationUI: "passed",
        checks,
        errors,
        unexpected,
        writes: "synthetic intercepted APIs only",
      },
      null,
      2,
    ),
  );
  writeFileSync(
    new URL("ui-result.json", out),
    JSON.stringify({ status: "passed", checks, errors, unexpected }, null, 2),
  );
} catch (e) {
  console.log(JSON.stringify({ errors, unexpected }, null, 2));
  if (qaPage && !qaPage.isClosed()) {
    console.log(
      JSON.stringify(
        {
          apps,
          at: qaPage.url(),
          text: await qaPage.locator("body").innerText(),
        },
        null,
        2,
      ),
    );
    await qaPage.screenshot({
      path: new URL("failure.png", out).pathname.replace(
        /^\/([A-Za-z]:)/,
        "$1",
      ),
      fullPage: true,
    });
  }
  throw e;
} finally {
  await browser.close();
}
