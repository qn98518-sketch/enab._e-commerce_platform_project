// Launch against a local production build. UI-only identity is synthetic.
// The authorized server-side data comes from a read-only Supabase transaction.
// Do not save screenshots, row values, or session data.
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";
const apiReq = createRequire(import.meta.url);
apiReq("reflect-metadata");
const { chromium } = apiReq("playwright");
const root = "../../";
const { createPool } = apiReq("../src/database.ts");
const { AdminService } = apiReq("../src/admin/service.ts");
const { WorkspaceContext } = apiReq("../src/workspace/context.ts");
const { adminScreens } = apiReq("@enab/shared/admin");
const env = apiReq("dotenv").parse(readFileSync(root + "apps/web/.env.local")),
  ref = new URL(env.NEXT_PUBLIC_SUPABASE_URL).hostname.split(".")[0];
const base = "http://127.0.0.1:" + (Number(process.env.ADMIN_QA_PORT) || 3047),
  now = new Date().toISOString(),
  id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`,
  actor = id(1),
  modules = process.argv.includes("--modules");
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

// Keep the controller allowlist explicit. Read-only transactions also protect
// against a future GET handler that starts persisting data.
function moduleReader(pool, qa) {
  const req = { auth: { id: qa } };
  const db = {
    async connect() {
      const c = await pool.connect();
      return {
        query(sql, params) {
          if (/^BEGIN\b/i.test(sql)) sql = "BEGIN READ ONLY";
          // Two GETs share helpers with write handlers. PostgreSQL rejects
          // row locks in READ ONLY. Keep all joins and access checks intact.
          if (
            sql ===
              "SELECT * FROM enab.application WHERE id=$1 AND retired_at IS NULL FOR UPDATE" ||
            sql ===
              "SELECT p.*,s.owner_id,s.status AS shop_status FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id WHERE p.id=$1 FOR UPDATE OF p"
          ) {
            sql = sql.split(" FOR UPDATE")[0];
          }
          return c.query(sql, params);
        },
        release: () => c.release(),
      };
    },
    async query(sql, params) {
      const c = await this.connect();
      try {
        await c.query("BEGIN READ ONLY");
        return await c.query(sql, params);
      } finally {
        await c.query("ROLLBACK").finally(() => c.release());
      }
    },
  };
  const workspace = new (apiReq(
      "../src/workspace/index.ts",
    ).workspaceControllers(db)[1])(),
    cms = new (apiReq("../src/cms/index.ts").cmsControllers(db)[1])(),
    academy = new (apiReq("../src/academy/index.ts").academyController(db))(),
    verification = new (apiReq("../src/verification.ts").verificationController(
      db,
    ))(),
    finance = new (apiReq("../src/seller-tools/index.ts").sellerToolsController(
      db,
    ))(),
    delivery = new (apiReq("../src/fulfilment.ts").fulfilmentController(db))(),
    trial = new (apiReq("../src/admin/trial.ts").AdminTrial)(
      new WorkspaceContext(db),
    );
  const cache = new Map();
  async function read(path, q) {
    switch (path) {
      case "/admin/practice":
        return trial.run(qa);
      case "/cms/entries":
        return cms.list(req, q);
      case "/workspace/capabilities":
        return workspace.capabilities(req);
      case "/workspace/bootstrap":
        assert.equal(q.mode, "review");
        return workspace.bootstrap(req, q.shopId, q.mode);
      case "/workspace/help/admin":
        return workspace.adminHelp(req);
      case "/workspace/policies/drafts":
        return workspace.draftPolicies(req);
      case "/workspace/tickets":
        assert.equal(q.queue, "1");
        return workspace.tickets(req, q.queue);
      case "/verification/review":
        return verification.queue(req);
      case "/seller-tools/finance-shops":
        return finance.financeShops(req);
      case "/seller-tools/finance":
        assert.equal(q.review, "1");
        return finance.financeOverview(req, q);
      case "/seller-tools/shipments/review":
        return finance.shipmentQueue(req, q);
      case "/fulfilment/review":
        return delivery.queue(req, q);
    }
    const [, domain, resource, id, part] = path.split("/");
    if (domain === "academy" && resource === "manage")
      return academy.list(req, id, q);
    if (domain === "workspace") {
      if (resource === "product-images" && part === "review") {
        let contentType, body;
        await workspace.imageRead(req, id, part, {
          setHeader(k, v) {
            if (k === "Content-Type") contentType = v;
          },
          send(data) {
            body = data;
          },
        });
        assert.ok(contentType?.startsWith("image/") && body?.length);
        return { contentType, body };
      }
      if (resource === "seller-applications" && part === "events")
        return workspace.appEvents(req, id);
      if (resource === "seller-applications" && part === "evidence")
        return workspace.appEvidence(req, id);
      if (resource === "submissions" && part === "origin-evidence")
        return workspace.submissionEvidence(req, id);
      if (resource === "tickets" && part === "messages")
        return workspace.ticketMessages(req, id);
      if (resource === "tickets" && part === "attachments")
        return workspace.ticketAttachments(req, id);
      if (resource === "tickets" && part === "events")
        return workspace.ticketEvents(req, id);
    }
    throw Error("No allowed route");
  }
  return (path, url) => {
    const key = path + url.search;
    if (!cache.has(key))
      cache.set(key, read(path, Object.fromEntries(url.searchParams)));
    return cache.get(key);
  };
}
async function checkModule(page, screen, seen) {
  const { adapter, id, title } = screen;
  await page
    .getByRole("heading", { name: title, level: 1, exact: true })
    .first()
    .waitFor();
  const expected = {
    cms: ["/cms/entries"],
    academy: ["/academy/manage/"],
    lab: ["/admin/practice"],
    preview: ["/admin/practice"],
    applications: ["/workspace/bootstrap"],
    products: ["/workspace/bootstrap"],
    support: ["/workspace/tickets"],
    policies: ["/workspace/policies/drafts", "/workspace/help/admin"],
    finance: ["/seller-tools/finance-shops"],
    verification: ["/verification/review"],
    fulfilment: ["/fulfilment/review", "/seller-tools/shipments/review"],
  }[adapter];
  for (const prefix of expected) {
    if (![...seen].some((p) => p.startsWith(prefix)))
      await page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname.startsWith("/api/backend" + prefix) &&
          r.ok(),
      );
  }
  if (["cms", "academy"].includes(adapter))
    await page.locator('section[aria-busy="false"]').first().waitFor();
  if (["lab", "preview"].includes(adapter))
    await page.locator("fieldset legend").first().waitFor();
  if (["products", "applications"].includes(adapter))
    await page
      .getByRole("heading", {
        level: 2,
        name: adapter === "products" ? "Sản phẩm đã gửi" : "Hồ sơ người bán",
      })
      .first()
      .waitFor();
  await page.waitForLoadState("networkidle");
  if (
    adapter === "finance" &&
    (await page.locator('[role="main"] select option').count())
  ) {
    assert.ok(seen.has("/seller-tools/finance"));
    await page
      .getByRole("heading", { name: "Lịch sử đối soát và chi trả" })
      .waitFor();
  }
  // The Next route announcer outside the admin main region also has role=alert.
  assert.equal(
    await page.locator('[role="main"] [role="alert"]:visible').count(),
    0,
    id,
  );
}

let stage = "init";
async function run() {
  const pool = createPool(),
    c = await pool.connect(),
    tables = new Map();
  let access, summary, readModule;
  try {
    await c.query("BEGIN READ ONLY");
    const qa = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)=$1 AND closed_at IS NULL AND status='active' AND email_verified_at IS NOT NULL",
        ["quannmth03121@fpt.edu.vn"],
      )
    ).rows[0].id;
    assert.equal(
      (await c.query("select current_user as u")).rows[0].u,
      "enab_app",
    );
    await c.query("select set_config('enab.actor_id',$1,true)", [qa]);
    const ctx = new WorkspaceContext(pool);
    ctx.tx = async (who, work) => {
      assert.equal(who, qa);
      return work(c);
    };
    const admin = new AdminService(ctx);
    access = await admin.access(qa);
    summary = await admin.summary(qa);
    assert.deepEqual(
      new Set(access.screens),
      new Set(adminScreens.map((s) => s.id)),
    );
    if (modules) readModule = moduleReader(pool, qa);
    else
      for (const s of adminScreens.filter(
        (s) => s.adapter === "table" && access.screens.includes(s.id),
      )) {
        stage = "read " + s.id;
        tables.set(s.id, await admin.list(qa, s.id, { size: 12 }));
      }
    if (!modules)
      console.log("PASS live table reads for second QA account", tables.size);
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
    if (!readModule) await pool.end();
  }
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const ctx = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1280, height: 850 },
    });
    await ctx.addInitScript(
      ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
      { key: "sb-" + ref + "-auth-token", session },
    );
    const errors = [];
    await ctx.route("**/*", async (route) => {
      const r = route.request(),
        url = new URL(r.url());
      if (url.origin !== base || r.method() !== "GET") return route.abort();
      if (!url.pathname.startsWith("/api/backend/")) return route.continue();
      const path = url.pathname.slice("/api/backend".length);
      const json = (value) => route.fulfill({ json: value });
      if (path === "/admin/access")
        return json({
          ...access,
          actor: { id: actor, displayName: "QA", email: user.email },
        });
      if (path === "/admin/summary") return json(summary);
      if (
        path.startsWith("/admin/tables/") &&
        tables.has(path.split("/").at(-1))
      )
        return json(tables.get(path.split("/").at(-1)));
      if (path === "/auth/me")
        return json({
          id: actor,
          displayName: "QA",
          email: user.email,
          preferences: {},
          shops: [],
          expiresAt: new Date(Date.now() + 86400000).toISOString(),
        });
      if (path === "/commerce/cart")
        return json({
          revision: 0,
          lines: [],
          subtotal: 0,
          selectedSubtotal: 0,
        });
      if (["/products", "/workspace/preferences/favorites"].includes(path))
        return json([]);
      if (readModule) {
        try {
          const data = await readModule(path, url);
          if (path.startsWith("/workspace/product-images/"))
            return route.fulfill({
              ...data,
              headers: { "Cache-Control": "no-store" },
            });
          return await json(data);
        } catch (e) {
          errors.push(
            [
              path.split("/").slice(0, 3).join("/"),
              e.name,
              e.code,
              e.getStatus?.(),
            ].join(" "),
          );
          return route.fulfill({
            status: 500,
            json: { message: "QA read failed" },
          });
        }
      }
      errors.push(path.split("/").slice(0, 3).join("/"));
      return route.abort();
    });
    const pending = modules
      ? adminScreens.filter((s) => s.adapter !== "table").map((s) => s.id)
      : [...tables.keys()];
    const count = pending.length;
    let passed = 0;
    let details = 0,
      empty = 0;
    await Promise.all(
      [1, 2, 3].map(async () => {
        const page = await ctx.newPage();
        const seen = new Set();
        page.on("response", (r) => {
          if (r.ok())
            seen.add(new URL(r.url()).pathname.replace(/^\/api\/backend/, ""));
        });
        page.on("pageerror", () => errors.push("render"));
        page.setDefaultTimeout(18000);
        while (pending.length) {
          const id = pending.shift();
          seen.clear();
          try {
            await page.goto(base + "/admin?section=" + id, {
              waitUntil: "domcontentloaded",
            });
            if (modules) {
              await checkModule(
                page,
                adminScreens.find((s) => s.id === id),
                seen,
              );
              passed++;
            } else if (tables.get(id).total) {
              await page
                .getByRole("button", { name: "Chi tiết", exact: true })
                .first()
                .click();
              await page.locator("dialog[open]").waitFor();
              details++;
            } else {
              await page
                .getByText("Chưa có kết quả phù hợp", { exact: true })
                .waitFor();
              empty++;
            }
          } catch (e) {
            console.log("FAIL", id, e.name);
            errors.push(id);
          }
        }
      }),
    );
    console.log({ passed, details, empty, errors: [...new Set(errors)] });
    assert.equal(errors.length, 0);
    assert.equal(passed + details + empty, count);
  } finally {
    await browser.close();
    if (readModule) await pool.end();
  }
}
run().catch((e) => {
  console.error("FAILED", stage, e.name, e.code, e.getStatus?.());
  process.exitCode = 1;
});
