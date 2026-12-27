import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL("../", import.meta.url)),
  req = createRequire(root + "package.json"),
  apiReq = createRequire(root + "apps/api/package.json"),
  { chromium } = req("playwright");
const { adminScreens, adminGroups, caseSpecs, simulate, emptyTrial } = req(
  root + "packages/shared/dist/admin-contracts.js",
);
const env = apiReq("dotenv").parse(readFileSync(root + "apps/web/.env.local")),
  ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = "http://127.0.0.1:" + (Number(process.env.ADMIN_QA_PORT) || 3047),
  now = new Date().toISOString(),
  id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  actor = id(1),
  other = id(2);
const user = {
  id: actor,
  aud: "authenticated",
  role: "authenticated",
  email: "admin-qa@example.invalid",
  email_confirmed_at: now,
  created_at: now,
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: { display_name: "Admin QA" },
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
    .join(".") + ".synthetic-only";
const session = {
  access_token: token,
  refresh_token: "synthetic-only",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  token_type: "bearer",
  user,
};
const permissions = [
  ...new Set([
    ...adminScreens.map((s) => s.permission),
    ...adminGroups.map((g) => "admin." + g.id + ".manage"),
  ]),
];
const browser = await chromium.launch({ channel: process.env.ADMIN_BROWSER || "chrome", headless: true }),
  checks = [],
  errors = [],
  unexpected = [],
  requests = [],
  mockWrites = [];
let page;
const ok = (s) => {
  checks.push(s);
  console.log("PASS " + s);
};
const row = {
  id: id(11),
  display_name: "Người dùng QA",
  email: "qa@example.invalid",
  status: "active",
  created_at: now,
  revision: 2,
};
const columns = [
  { key: "id", label: "Mã" },
  { key: "display_name", label: "Họ tên" },
  { key: "email", label: "Email" },
  { key: "status", label: "Trạng thái" },
];
async function context({ auth = true, restricted = false } = {}) {
  const c = await browser.newContext({
    serviceWorkers: "block",
    viewport: { width: 1440, height: 1000 },
    reducedMotion: "reduce",
  });
  if (auth)
    await c.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: `sb-${ref}-auth-token`, session },
    );
  let trial = { revision: 0, state: emptyTrial() };
  await c.route("**/*", async (route) => {
    const r = route.request(),
      u = new URL(r.url());
    if (u.origin !== base) return route.abort();
    if (!u.pathname.startsWith("/api/backend/")) return route.continue();
    const path = u.pathname.slice("/api/backend".length);
    requests.push({ path, query: u.search, method: r.method() });
    const json = (v, status = 200) =>
      route.fulfill({
        status,
        contentType: "application/json",
        body: JSON.stringify(v),
      });
    if (path === "/admin/practice") {
      if (r.method() === "POST") {
        const body = r.postDataJSON();
        if (body.revision !== trial.revision)
          return json({ message: "stale" }, 409);
        trial = {
          revision: trial.revision + 1,
          state: simulate(trial.state, body.event),
        };
      }
      return json(trial);
    }
    if (path === "/admin/requests")
      return json({
        rows: [
          {
            id: id(77),
            screen: "privacy",
            status: "assigned",
            title: "Hồ sơ QA",
            updated_at: now,
            reason: "Đã nhận hồ sơ QA",
            data: { type: "Truy xuất", details: "Tài khoản" },
          },
        ],
        shops: [],
        choices: [],
        guidance: [],
      });
    if (path === "/workspace/support-orders") return json([]);
    if (path === "/workspace/tickets") return json([]);
    if (r.method() !== "GET") {
      mockWrites.push({ path, body: r.postDataJSON() });
      if (path === "/admin/catalog/categories/" + row.id && r.method() === "PATCH")
        return json({ id:row.id, revision:3 });
      if (path === "/admin/workflows")
        return json({ id: id(70), revision: 0, status: "draft" });
      if (path.startsWith("/workspace/submissions/")) return json({ ok: true });
      return json({ message: "Fixture rejects unsupported mutation" }, 400);
    }
    if (path === "/workspace/capabilities")
      return json({
        applicationReview: true,
        listingReview: true,
        shops: [],
        reviewShops: [{ id: other, name: "Shop QA" }],
      });
    if (path === "/workspace/bootstrap")
      return json({
        applications: [],
        submissions: mockWrites.some((w) =>
          w.path.startsWith("/workspace/submissions/"),
        )
          ? []
          : [
              {
                id: id(9),
                draft_revision: 4,
                status: "pending",
                snapshot: {
                  name: "Sản phẩm QA",
                  price: 45000,
                  stock: 3,
                  unit: "cái",
                },
              },
            ],
        drafts: [],
        published: [],
        categories: [],
        status: { status: "active" },
        profile: null,
        payout: null,
        ops: null,
      });
    if (path === "/auth/me")
      return json({
        id: actor,
        email: user.email,
        displayName: "Admin QA",
        shops: [],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "/commerce/cart")
      return json({
        cartId: id(7),
        revision: 0,
        lines: [],
        subtotal: 0,
        selectedSubtotal: 0,
      });
    if (["/products", "/workspace/preferences/favorites"].includes(path))
      return json([]);
    if (path === "/admin/access")
      return json({
        actor: { id: actor, email: user.email, displayName: "Admin QA" },
        permissions: restricted ? ["content.moderate"] : permissions,
        screens: restricted ? ["policies"] : adminScreens.map((s) => s.id),
      });
    if (path === "/admin/summary" && restricted)
      return json({ queues: [], at: now });
    if (path === "/admin/summary")
      return json({
        queues: [
          {
            screen: "seller-app",
            label: "Hồ sơ bán hàng",
            pending: 3,
            total: 5,
          },
          {
            screen: "product-review",
            label: "Sản phẩm chờ duyệt",
            pending: 2,
            total: 7,
          },
        ],
        at: now,
      });
    if (path === "/admin/tables/taxonomy") {
      return json({
        columns: [{ key: "name", label: "Ngành hàng" }, {key:"rules", label:"Thuộc tính và quy tắc"}],
        items: [{ ...row, name: "Thủ công", parent_id:null, status:"true",
          rules:{revision:2,attributes:[],origin_evidence_required:false} }],
        total:1,page:1,size:12,statuses:["true","false"],
      });
    }
    if (path.startsWith("/admin/tables/")) {
      return json({
        columns,
        items: [row],
        total: 25,
        page: Number(u.searchParams.get("page") || 1),
        size: 12,
        statuses: ["active", "locked"],
      });
    }
    unexpected.push(path);
    return json({ message: "Unexpected fixture request" }, 404);
  });
  return c;
}

try {
  const guest = await context({ auth: false });
  page = await guest.newPage();
  await page.goto(base + "/admin/portal#orders");
  await page.waitForURL(base + "/admin?section=orders");
  assert.equal(
    await page
      .getByRole("link", { name: "Đăng nhập", exact: true })
      .getAttribute("href"),
    "/account?view=signin&next=%2Fadmin%3Fsection%3Dorders",
  );
  await guest.close();
  ok("Cuog bookmark resumes through the enab signin flow");
  const ctx = await context();
  page = await ctx.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "/admin/portal#orders");
  await page.getByRole("button", { name: "Chi tiết", exact: true }).click();
  await page.locator('dialog[open] a[href*="order-timeline"]').click();
  await page.getByRole("button", { name: "Chi tiết", exact: true }).waitFor();
  assert.ok(
    requests.some(
      (r) =>
        r.path === "/admin/tables/order-timeline" &&
        new URLSearchParams(r.query).get("ref") === row.id,
    ),
  );
  await page.getByRole("link", { name: "Xem tất cả", exact: true }).click();
  await page.waitForURL(base + "/admin?section=order-timeline");
  ok("Order timeline carries the exact order and can clear its scope");
  await page.goto(base + "/admin?section=product-review");
  await page
    .getByRole("combobox", { name: /Gian hàng cần kiểm tra/ })
    .selectOption(other);
  await page.waitForURL(base + "/admin?section=product-review&shopId=" + other);
  await page
    .getByRole("combobox", { name: "Thao tác", exact: true })
    .selectOption("approved");
  await page.locator("select[name=verified]").selectOption("Không đạt");
  await page
    .locator("textarea[name=reason]")
    .fill("Đã kiểm tra thông tin sản phẩm");
  await page.getByRole("button", { name: "Xác nhận thao tác" }).click();
  await page.getByText(/Chỉ có thể duyệt khi/).waitFor();
  assert.equal(mockWrites.length, 0);
  await page.locator("select[name=verified]").selectOption("Đạt");
  await page.getByRole("button", { name: "Xác nhận thao tác" }).click();
  await page.getByText("Chưa có sản phẩm gửi duyệt.").waitFor();
  assert.equal(mockWrites.length, 1);
  assert.equal(mockWrites[0].body.revision, 4);
  assert.equal(mockWrites[0].body.action, "approved");
  assert.ok(
    requests.some(
      (r) =>
        r.path === "/workspace/submissions/" + id(9) + "/decision" &&
        new URLSearchParams(r.query).get("shopId") === other,
    ),
  );
  ok(
    "Scoped product decision requires verified evidence, preserves revision and refreshes review list",
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/admin?section=certificate-eligibility");
  await page.getByRole("button", { name: "Chi tiết", exact: true }).click();
  await page.locator('dialog[open] a[href*="learners"]').waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  ok("Mobile record navigation works without overflow");
  page.setDefaultTimeout(15000);
  const button = (name) => page.getByRole("button", { name, exact: true });
  const targets = adminScreens.filter(
    (s) =>
      caseSpecs[s.id] ||
      [
        "sessions",
        "community-accounts",
        "payment-callbacks",
        "b2b-enforcement",
        "access-log",
      ].includes(s.id) ||
      ["lab", "preview"].includes(s.adapter),
  );
  assert.equal(targets.length, 33);
  for (const s of targets) {
    await page.goto(base + "/admin?section=" + s.id);
    if (s.adapter === "table") {
      await button("Chi tiết").click();
      await page.locator("dialog[open]").waitFor();
      assert.ok(requests.some((r) => r.path === "/admin/tables/" + s.id));
      await page.keyboard.press("Escape");
    } else {
      await button("Bắt đầu phiên thử").waitFor();
      if (s.adapter === "preview")
        await page.getByText("59 luồng", { exact: true }).waitFor();
    }
    assert.ok(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
      s.id + " overflow",
    );
    ok(s.id + " mobile");
  }
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto(base + "/admin?section=taxonomy");
  await page.getByText("Chưa thiết lập thuộc tính · Không yêu cầu minh chứng xuất xứ", {exact:true}).waitFor();
  assert.equal(await page.getByText(/origin_evidence_required/).count(),0);
  await button("Chi tiết").click();
  await page.locator("dialog[open]").getByText(/Phiên bản 2/).waitFor();
  await page.getByText("Chỉnh sửa danh mục", {exact:true}).click();
  await page.locator('dialog [name="name"]').fill("Thủ công QA");
  await page.locator('dialog form:has([name="name"]) [name="reason"]').fill("Kiểm tra sửa danh mục");
  await button("Lưu danh mục").click();
  await page.locator("dialog[open]").waitFor({state:"detached"});
  assert.equal(mockWrites.at(-1).path, "/admin/catalog/categories/" + row.id);
  assert.equal(mockWrites.at(-1).body.revision, 2);
  assert.equal(mockWrites.at(-1).body.originEvidenceRequired, false);
  ok("Category edit retains revision and false evidence flag");
  await page.goto(base + "/admin?section=reviews");
  await button("Chi tiết").waitFor();
  assert.equal(await page.getByText("Màn liên quan",{exact:true}).count(),0);
  await page.goto(base + "/admin?section=permissions");
  await button("Chi tiết").waitFor();
  assert.equal(await page.getByText(/Xuất trang CSV/).count(),0);
  ok("Category summary and details, related strip and permission matrix CSV");
  await page.goto(base + "/admin?section=course-categories");
  await button("Tạo hồ sơ").click();
  await page.locator("[name=title]").fill("Danh mục QA");
  await page.locator("[name=level]").selectOption({ label: "Cơ bản" });
  await page.locator("[name=skills]").fill("Chăm sóc khách hàng");
  await page.locator("[name=position]").fill("5");
  await page.locator("[name=reason]").fill("Kiểm thử tạo danh mục");
  await button("Xác nhận thao tác").click();
  await button("Tạo hồ sơ").waitFor();
  assert.equal(mockWrites.at(-1).body.fields.position, 5);
  assert.equal(mockWrites.at(-1).body.screen, "course-categories");
  ok("Academy category form sends typed fields");
  await page.goto(base + "/admin?section=auction-lots");
  await button("Bắt đầu phiên thử").click();
  for (const [key, value] of Object.entries({
    name: "Lô thử nghiệm",
    opening: "100",
    step: "20",
    minutes: "5",
  }))
    await page.locator("input[name=" + key + "]").fill(value);
  await button("Tạo lô").click();
  await button("Mở lô").click();
  await button("Đặt giá").waitFor();
  await page.goto(base + "/admin?section=auction-bids");
  await page.locator("input[name=amount]").fill("120");
  await button("Đặt giá").click();
  await page.getByText(/1 lượt đặt/).waitFor();
  await button("Chốt lô").click();
  await page.getByText(/Lô thử nghiệm · Đã đóng/).waitFor();
  await page.goto(base + "/admin?section=auction-orders");
  await button("Khởi tạo thanh toán").waitFor();
  ok("Trial lot, bid and winner continue across screens");
  await page.goto(base + "/admin?section=channel-preview");
  await page.locator("summary").filter({hasText:"ADM-SYS-023"}).click();
  await page.getByText(/Chưa tới lịch phát/).waitFor();
  await button("+ 30 phút").click();
  await page.getByText(/Đã tới lịch phát/).waitFor();
  ok("Trial time advances the preview without changing the system clock");
  await page.goto(base + "/support?case=" + id(77));
  await page.getByText("Đã nhận hồ sơ QA", { exact: true }).waitFor();
  await button("Tạo hồ sơ").click();
  await page.locator("input[name=title]").fill("Yêu cầu của tôi");
  await page.locator("select[name=type]").selectOption({ label: "Chỉnh sửa" });
  await page.locator("textarea[name=details]").fill("Hồ sơ cá nhân");
  await page.locator("textarea[name=reason]").fill("Kiểm thử hồ sơ");
  await button("Xác nhận thao tác").click();
  await page.getByText("Đã cập nhật danh sách.").waitFor();
  assert.equal(mockWrites.at(-1).body.screen, "privacy");
  ok("Support opens the notified case and submits a member request");
  await ctx.close();
  const limited = await context({ restricted: true });
  page = await limited.newPage();
  await page.goto(base + "/admin/portal#payment-exceptions");
  await page.getByText(/không có quyền truy cập/).waitFor();
  assert.ok(
    !requests.some((r) => r.path === "/admin/tables/payment-exceptions"),
  );
  await limited.close();
  ok("Restricted role does not request hidden reports");
  assert.deepEqual(errors, []);
  assert.deepEqual(unexpected, []);
} catch (e) {
  console.error({ errors, unexpected, requests: requests.slice(-6) });
  throw e;
} finally {
  await browser.close();
}
