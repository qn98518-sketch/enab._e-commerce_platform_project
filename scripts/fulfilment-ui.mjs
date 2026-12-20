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
const base = process.env.FULFILMENT_UI_BASE ?? "http://127.0.0.1:3023";
assert.match(base, /^http:\/\/(localhost|127\.0\.0\.1):\d+$/);
const id = (n) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const actor = id(1),
  room = id(2),
  now = new Date().toISOString();
const user = {
  id: actor,
  email: "fulfilment-fixture@example.invalid",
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
const shop = id(2),
  orderId = id(3);
let proofCounter = 10,
  denyReview = false;
const order = {
  id: orderId,
  number: "901",
  checkoutId: id(4),
  shopId: shop,
  shopName: "Gian hàng fixture",
  status: "pending",
  paymentStatus: "unpaid",
  method: "cod",
  createdAt: now,
  updatedAt: now,
  recipient: {
    name: "Người nhận fixture",
    phone: "0000000000",
    city: "Hà Nội",
    address: "Không giao hàng",
  },
  invoice: null,
  delivery: "standard",
  subtotal: 28000,
  discount: 2800,
  shipping: 25000,
  extraFees: 0,
  total: 50200,
  lines: [
    {
      skuId: id(5),
      name: "Sản phẩm fixture",
      variant: null,
      quantity: 1,
      unitPrice: 28000,
      discount: 2800,
      image: null,
    },
  ],
  shipments: [],
  proofs: [],
};
const commands = [],
  proofWrites = [],
  decisions = [],
  errors = [];
let downloads = 0;
const browser = await chromium.launch({ headless: true, channel: "chrome" });
try {
  const c = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    serviceWorkers: "block",
  });
  await c.addInitScript(
    ({ key, session }) => localStorage.setItem(key, JSON.stringify(session)),
    { key: `sb-${ref}-auth-token`, session },
  );
  await c.route("**/*.supabase.co/**", (r) => r.abort());
  await c.route("**/api/backend/**", async (route) => {
    const req = route.request(),
      path = new URL(req.url()).pathname.slice("/api/backend".length);
    const json = (v, status = 200) =>
      route
        .fulfill({
          status,
          contentType: "application/json",
          body: JSON.stringify(v),
        })
        .catch(() => {});
    if (path === "/products") return json([]);
    if (path === "/auth/me")
      return json({
        id: actor,
        email: user.email,
        displayName: "Fixture",
        shops: [{ id: shop, name: order.shopName }],
        preferences: {},
        expiresAt: new Date(Date.now() + 86400000).toISOString(),
      });
    if (path === "/commerce/cart")
      return json({
        ownerId: actor,
        id: id(8),
        revision: 0,
        lines: [],
        selectedSubtotal: 0,
      });
    if (path === "/fulfilment/orders")
      return json({
        items: [order],
        hasMore: false,
        summary: {
          pending: Number(order.status === "pending"),
          processing: Number(
            ["confirmed", "processing"].includes(order.status),
          ),
          shipping: Number(order.status === "shipping"),
          unpaidDelivered: Number(order.status === "delivered"),
        },
      });
    if (path === `/fulfilment/orders/${orderId}/transition`) {
      const v = req.postDataJSON();
      assert.equal(v.expectedStatus, order.status);
      assert.equal("actorId" in v, false);
      assert.equal("price" in v, false);
      commands.push(v);
      await new Promise((r) => setTimeout(r, 150));
      order.status = v.target;
      if (v.target === "shipping")
        order.shipments = [
          {
            id: id(7),
            carrier: v.carrier,
            tracking: v.tracking,
            status: "shipping",
          },
        ];
      return json({ ok: true });
    }
    if (path === `/fulfilment/orders/${orderId}/proofs`) {
      const v = req.postDataJSON();
      proofWrites.push(v);
      assert.equal(v.amount, v.kind === "cod_receipt" ? order.total : null);
      order.proofs.unshift({
        id: id(proofCounter++),
        orderId,
        kind: v.kind,
        amount: v.amount,
        reference: v.reference,
        occurredAt: v.occurredAt,
        note: v.note,
        fileName: v.fileName,
        mimeType: v.mimeType,
        status: "submitted",
        reason: null,
        submittedAt: now,
        reviewedAt: null,
      });
      return json({ id: order.proofs[0].id }, 201);
    }
    if (path === "/fulfilment/review")
      return denyReview
        ? json(
            { message: "Tài khoản chưa được cấp quyền đối soát độc lập." },
            403,
          )
        : json({
            items: order.proofs
              .filter((p) => p.status === "submitted")
              .map((p) => ({
                ...p,
                orderNumber: "901",
                shopName: order.shopName,
                orderStatus: order.status,
                total: order.total,
              })),
            hasMore: false,
          });
    if (/^\/fulfilment\/proofs\/[^/]+\/file$/.test(path)) {
      downloads++;
      return route.fulfill({
        status: 200,
        contentType: "application/pdf",
        headers: {
          "Content-Disposition": "attachment; filename*=UTF-8''fixture.pdf",
          "Cache-Control": "no-store",
          "X-Content-Type-Options": "nosniff",
        },
        body: Buffer.from("%PDF-1.7 fixture"),
      });
    }
    if (/^\/fulfilment\/proofs\/[^/]+\/decision$/.test(path)) {
      const v = req.postDataJSON(),
        p = order.proofs.find((p) => path.includes(p.id));
      assert.ok(p);
      decisions.push(v);
      p.status = v.decision;
      p.reason = v.reason;
      if (v.decision === "approved") {
        if (p.kind === "delivery") {
          order.status = "delivered";
          order.shipments[0].status = "delivered";
        } else {
          order.status = "completed";
          order.paymentStatus = "succeeded";
        }
      }
      return json({ ok: true });
    }
    return json({ message: "Fixture route not defined" }, 404);
  });
  const page = await c.newPage();
  page.on("pageerror", (e) => errors.push(e.name));
  const openOrder = async () => {
    await page.goto(base + "/seller?section=orders");
    await page
      .getByRole("button", { name: "Xem đơn EN-901", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Đơn EN-901", exact: true })
      .waitFor();
  };
  const confirm = async (button) => {
    await page.getByRole("button", { name: button, exact: true }).click();
    await page
      .getByRole("button", { name: "Xác nhận lưu", exact: true })
      .click();
    await page
      .getByRole("button", {
        name:
          button === "Xác nhận đơn"
            ? "Bắt đầu chuẩn bị"
            : "Bàn giao vận chuyển",
        exact: true,
      })
      .waitFor();
  };
  await openOrder();
  await confirm("Xác nhận đơn");
  await confirm("Bắt đầu chuẩn bị");
  await page
    .getByRole("button", { name: "Bàn giao vận chuyển", exact: true })
    .click();
  await page.getByRole("button", { name: "Xác nhận lưu", exact: true }).click();
  assert.equal(commands.length, 2, "missing handover fields must not POST");
  await page
    .getByLabel("Đơn vị vận chuyển", { exact: true })
    .fill("Vận chuyển thủ công fixture");
  await page
    .getByLabel("Mã vận đơn / biên bản bàn giao", { exact: true })
    .fill("FIXTURE-901");
  await page.getByRole("button", { name: "Xác nhận lưu", exact: true }).click();
  await page
    .getByRole("heading", {
      name: "Gửi xác nhận giao hàng để đối soát",
      exact: true,
    })
    .waitFor();
  assert.equal(commands.length, 3);
  assert.equal(
    await page
      .getByRole("button", { name: "Đánh dấu hoàn tất", exact: true })
      .count(),
    0,
  );
  const submitProof = async (ref) => {
    await page
      .getByLabel("Số biên bản / tham chiếu chứng từ", { exact: true })
      .fill(ref);
    const at = new Date(Date.now() - 60000);
    at.setMinutes(at.getMinutes() - at.getTimezoneOffset());
    await page
      .getByLabel("Thời điểm ghi trên chứng từ", { exact: true })
      .fill(at.toISOString().slice(0, 16));
    await page
      .getByLabel("Nội dung chứng từ", { exact: true })
      .fill("Chứng từ fixture, không giao dịch thật.");
    await page
      .getByLabel("Tệp chứng từ (PDF, PNG, JPEG; tối đa 2 MB)", { exact: true })
      .setInputFiles({
        name: "fixture.pdf",
        mimeType: "application/pdf",
        buffer: Buffer.from("%PDF-1.7 fixture"),
      });
    await page
      .getByRole("button", { name: "Gửi chứng từ để đối soát", exact: true })
      .click();
    await page.locator(".fl-proof").filter({ hasText: ref }).waitFor();
  };
  const review = async (decision) => {
    await page.goto(base + "/admin?section=fulfilment");
    await page
      .getByRole("heading", { name: "EN-901 · Gian hàng fixture", exact: true })
      .waitFor();
    await page
      .getByLabel("Lý do/kết quả đối soát", { exact: true })
      .fill("Kết quả fixture: " + decision);
    if (decision === "approved")
      await page
        .getByLabel("Tôi đã kiểm tra chứng từ và độc lập với giao dịch này.", {
          exact: true,
        })
        .check();
    await page
      .getByRole("button", {
        name:
          decision === "approved"
            ? "Duyệt chứng từ"
            : "Từ chối, yêu cầu gửi lại",
        exact: true,
      })
      .click();
    await page
      .getByRole("heading", {
        name: "Không có chứng từ chờ bạn đối soát",
        exact: true,
      })
      .waitFor();
  };
  await submitProof("DELIVERY-REJECT");
  assert.equal(proofWrites.length, 1);
  await review("rejected");
  assert.equal(order.status, "shipping");
  assert.equal(order.paymentStatus, "unpaid");
  await openOrder();
  await page
    .getByText("Kết quả: Kết quả fixture: rejected", { exact: true })
    .waitFor();
  await submitProof("DELIVERY-APPROVE");
  await review("approved");
  assert.equal(order.status, "delivered");
  assert.equal(order.paymentStatus, "unpaid");
  await openOrder();
  await page
    .getByText("Gửi chứng từ đã nhận/đối soát đủ COD", { exact: true })
    .waitFor();
  await submitProof("COD-RECEIPT");
  await review("approved");
  assert.equal(order.status, "completed");
  assert.equal(order.paymentStatus, "succeeded");
  assert.equal(proofWrites.length, 3);
  assert.equal(new Set(proofWrites.map((p) => p.requestKey)).size, 3);
  await openOrder();
  assert.equal(
    await page
      .getByRole("button", { name: "Bàn giao vận chuyển", exact: true })
      .count(),
    0,
  );
  assert.equal(
    await page
      .getByRole("button", { name: "Gửi chứng từ để đối soát", exact: true })
      .count(),
    0,
  );
  const dl = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "Tải chứng từ fixture.pdf", exact: true })
    .first()
    .click();
  await (await dl).cancel();
  assert.equal(downloads, 1);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(base + "/seller?section=orders");
  await page.locator("html").evaluate((e) => (e.style.fontSize = "200%"));
  await page
    .getByRole("button", { name: "Xem đơn EN-901", exact: true })
    .waitFor();
  assert.ok(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
    "mobile200% must not overflow",
  );
  denyReview = true;
  await page.goto(base + "/admin?section=fulfilment");
  await page
    .getByRole("alert")
    .filter({ hasText: "chưa được cấp quyền" })
    .waitFor();
  assert.equal(
    await page
      .getByRole("button", { name: "Duyệt chứng từ", exact: true })
      .count(),
    0,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Passed local fulfilment UI: owner progression, required handover, delivery/COD separated, reject/resubmit, independent review, evidence download, distinct keys, server403 removal, mobile390/200%, no pageerror. Auth/API fixtures only; no cloud orders.",
  );
} finally {
  await browser.close();
}
