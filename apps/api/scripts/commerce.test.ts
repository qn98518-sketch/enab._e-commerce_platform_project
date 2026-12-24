import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import { CommerceService, quoteChanges } from "../src/commerce";
import {
  allocateDiscount,
  cartAddInput,
  cartChangeInput,
  checkoutInput,
  percentDiscount,
  placeCheckoutInput,
  type CheckoutQuote,
} from "@enab/shared/checkout";
const a = "00000000-0000-4000-8000-000000000001",
  qId = "00000000-0000-4000-8000-000000000002",
  sku = "00000000-0000-4000-8000-000000000003";
const input = {
  source: "buy_now",
  items: [{ skuId: sku, quantity: 1 }],
  recipient: {
    name: "Người mua",
    phone: "0900000000",
    city: "Hà Nội",
    ward: "Phường kiểm thử",
    address: "Địa chỉ kiểm thử",
  },
  delivery: "standard",
  method: "cod",
  code: "",
} as const;
function quote(): CheckoutQuote {
  return {
    id: qId,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 600000).toISOString(),
    source: "buy_now",
    cartId: null,
    revision: null,
    input: { ...input, items: [...input.items] },
    groups: [
      {
        shopId: a,
        shopName: "Shop",
        lines: [
          {
            skuId: sku,
            productId: sku,
            shopId: a,
            shopName: "Shop",
            name: "Sản phẩm",
            variant: null,
            image: null,
            quantity: 1,
            selected: true,
            unitPrice: 259000,
            available: 1,
            purchasable: true,
            lineTotal: 259000,
            discount: 0,
          },
        ],
        subtotal: 259000,
        shipping: 25000,
        discount: 0,
        extraFees: 0,
        total: 284000,
      },
    ],
    subtotal: 259000,
    shipping: 25000,
    discount: 0,
    extraFees: 0,
    total: 284000,
    voucherId: null,
    canConfirm: true,
    issues: [],
  };
}
test("GD02/GD03: integer VND discount, cap and exact acceptance total", () => {
  assert.equal(percentDiscount(259000, 10, 30000), 25900);
  assert.equal(259000 - percentDiscount(259000, 10, 30000) + 25000, 258100);
  assert.equal(percentDiscount(500000, 10, 30000), 30000);
  assert.equal(percentDiscount(259005, 10, 30000), 25901);
  assert.throws(() => percentDiscount(-1, 10, 30000));
  assert.throws(() => percentDiscount(100, 101, 30000));
});
test("one platform cap across shops, allocation preserves every dong and eligible scope", () => {
  const reduction = percentDiscount(259000 + 100000, 10, 30000),
    parts = allocateDiscount([259000, 0, 100000], reduction);
  assert.equal(reduction, 30000);
  assert.equal(parts[1], 0);
  assert.equal(
    parts.reduce((a, b) => a + b, 0),
    30000,
  );
  assert.ok(parts.every((v) => Number.isInteger(v) && v >= 0));
  assert.deepEqual(
    allocateDiscount([1, 1, 1], 1).reduce((a, b) => a + b, 0),
    1,
  );
  assert.deepEqual(allocateDiscount([0, 0], 0), [0, 0]);
  assert.throws(() => allocateDiscount([1], 2));
});
test("GD01: invalid quantities and forged cart/identity/prices are rejected server-side", () => {
  for (const quantity of [0, -1, 1.2, 1000, "1", NaN])
    assert.equal(
      cartAddInput.safeParse({ skuId: sku, quantity }).success,
      false,
    );
  assert.equal(
    cartChangeInput.safeParse({ revision: 1, selected: false }).success,
    true,
  );
  assert.equal(
    cartChangeInput.safeParse({ revision: 1, ownerId: a, selected: true })
      .success,
    false,
  );
  assert.equal(checkoutInput.safeParse({ ...input, total: 1 }).success, false);
  assert.equal(
    checkoutInput.safeParse({ ...input, method: "online" }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({ ...input, source: "personal" }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({ ...input, source: "personal", items: undefined })
      .success,
    true,
  );
  assert.equal(
    placeCheckoutInput.safeParse({ quoteId: qId, requestKey: a, paid: true })
      .success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({
      ...input,
      recipient: { ...input.recipient, phone: "abc" },
    }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({
      ...input,
      invoice: { name: "Hóa đơn", email: "invalid", taxCode: "", address: "" },
    }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({ ...input, buyerId: a }).success,
    false,
  );
});
test("GD04/GD05: per-line price/stock and shipping changes are explicit", () => {
  const before = quote(),
    after = structuredClone(before);
  after.groups[0].lines[0].unitPrice = 260000;
  after.groups[0].lines[0].available = 0;
  after.groups[0].shipping = 40000;
  after.shipping = 40000;
  const differences = quoteChanges(before, after);
  assert.ok(differences.some((v) => v.includes("giá đổi")));
  assert.ok(differences.some((v) => v.includes("tồn khả dụng")));
  assert.ok(differences.some((v) => v.includes("Phí giao")));
  assert.deepEqual(quoteChanges(before, structuredClone(before)), []);
  const allocationChanged = structuredClone(before);
  allocationChanged.groups[0].lines[0].discount = 1;
  allocationChanged.groups[0].lines[0].variant = "Biến thể mới";
  const allocationDifferences = quoteChanges(before, allocationChanged);
  assert.ok(allocationDifferences.some((v) => v.includes("phân bổ")));
  assert.ok(allocationDifferences.some((v) => v.includes("biến thể")));
});
function serviceFixture(
  options: {
    missing?: boolean;
    placed?: boolean;
    keyForOtherQuote?: boolean;
    active?: boolean;
    legacyAddress?: boolean;
  } = {},
) {
  const calls: { sql: string; args: unknown[] }[] = [];
  const client = {
    async query(sql: string, args: unknown[] = []) {
      calls.push({ sql, args });
      let rows: unknown[] = [];
      if (sql.startsWith("SELECT id FROM enab.account"))
        rows = options.active === false ? [] : [{ id: a }];
      if (sql.startsWith("SELECT snapshot,placed_at"))
        rows = options.missing
          ? []
          : [
              {
                snapshot: options.legacyAddress
                  ? {
                      ...quote(),
                      input: {
                        ...quote().input,
                        recipient: { ...input.recipient, ward: undefined },
                      },
                    }
                  : quote(),
                placed_at: options.placed ? new Date() : null,
                request_key: options.placed ? a : null,
              },
            ];
      if (sql.includes("enab.has_permission")) rows = [{ allowed: true }];
      if (sql.startsWith("SELECT id FROM enab.checkout_quote WHERE buyer_id"))
        rows = options.keyForOtherQuote ? [{ id: sku }] : [];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  return {
    service: new CommerceService({
      connect: async () => client,
    } as unknown as Pool),
    calls,
  };
}
test("GD06: retry of a consumed quote returns persisted orders, performs no writes", async () => {
  const f = serviceFixture({ placed: true });
  const result = await f.service.place(a, { quoteId: qId, requestKey: a });
  assert.equal(result.status, "placed");
  assert.equal(
    f.calls.some((c) => /^(INSERT|UPDATE|DELETE)/.test(c.sql)),
    false,
  );
  assert.equal(f.calls.at(-1)?.sql, "COMMIT");
});
test("quote lookup always scopes by buyer; a foreign/missing quote is 404", async () => {
  const f = serviceFixture({ missing: true });
  await assert.rejects(
    f.service.state(a, qId),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
  );
  const read = f.calls.find((c) => c.sql.startsWith("SELECT snapshot"));
  assert.ok(read?.sql.includes("buyer_id=$2"));
  assert.deepEqual(read?.args, [qId, a]);
  assert.equal(f.calls.at(-1)?.sql, "ROLLBACK");
});
test("an idempotency key cannot be attached to another checkout", async () => {
  const f = serviceFixture({ keyForOtherQuote: true });
  await assert.rejects(
    f.service.place(a, { quoteId: qId, requestKey: a }),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
});
test("locked/inactive accounts fail before touching a cart or order", async () => {
  const f = serviceFixture({ active: false });
  await assert.rejects(
    f.service.cart(a),
    (e: unknown) => e instanceof HttpException && e.getStatus() === 403,
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
});

test("a buy-now request cannot expose an unpublished SKU's internal code or price", async () => {
  const writes: string[] = [];
  const client = {
    async query(sql: string) {
      if (/^(INSERT|UPDATE|DELETE)/.test(sql)) writes.push(sql);
      const rows = sql.startsWith("SELECT id FROM enab.account")
        ? [{ id: a }]
        : sql.startsWith("SELECT k.id AS")
          ? [
              {
                skuId: sku,
                shopId: a,
                name: "PRIVATE-INTERNAL-CODE",
                unitPrice: 123456,
                purchasable: false,
              },
            ]
          : [];
      return { rows, rowCount: rows.length };
    },
    release() {},
  };
  const service = new CommerceService({
    connect: async () => client,
  } as unknown as Pool);
  await assert.rejects(
    service.preview(a, input),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 409 &&
      !JSON.stringify(e.getResponse()).includes("PRIVATE-INTERNAL-CODE"),
  );
  assert.deepEqual(writes, []);
});

test("B02: quoteChanges ignores stock fluctuations when remaining stock still satisfies requested quantity", () => {
  const before = quote();
  before.groups[0].lines[0].available = 10;
  before.groups[0].lines[0].quantity = 1;
  const slightlyLower = structuredClone(before);
  slightlyLower.groups[0].lines[0].available = 9;
  assert.deepEqual(quoteChanges(before, slightlyLower), []);

  const restocked = structuredClone(before);
  restocked.groups[0].lines[0].available = 15;
  assert.deepEqual(quoteChanges(before, restocked), []);

  const insufficient = structuredClone(before);
  insufficient.groups[0].lines[0].available = 0;
  assert.ok(
    quoteChanges(before, insufficient).some((v) => v.includes("tồn khả dụng")),
  );
});

test("B05: buyer order cancel relies on DB trigger without inserting a duplicate order_event", async () => {
  const calls: string[] = [];
  const client = {
    async query(sql: string) {
      calls.push(sql);
      if (sql.startsWith("SELECT id FROM enab.account"))
        return { rows: [{ id: a }], rowCount: 1 };
      if (sql.startsWith("SELECT status"))
        return {
          rows: [
            { status: "pending", checkout_quote_id: null, voucher_id: null },
          ],
          rowCount: 1,
        };
      if (sql.startsWith("SELECT 1 FROM enab.shipment"))
        return { rows: [], rowCount: 0 };
      return { rows: [], rowCount: 1 };
    },
    release() {},
  };
  const service = new CommerceService({
    connect: async () => client,
  } as unknown as Pool);
  const res = await service.cancel(a, qId, { reason: "Đổi ý" });
  assert.deepEqual(res, { ok: true });
  assert.equal(
    calls.some((sql) =>
      sql.includes("UPDATE enab.sales_order SET status='cancelled'"),
    ),
    true,
  );
  assert.equal(
    calls.some((sql) => sql.includes("INSERT INTO enab.order_event")),
    false,
  );
});

test("B07: invoice address rejects NUL control characters", () => {
  assert.equal(
    checkoutInput.safeParse({
      ...input,
      invoice: {
        name: "Công ty A",
        email: "ketoan@example.com",
        taxCode: "0123456789",
        address: "123\u0000ABC",
      },
    }).success,
    false,
  );
});

test("legacy pending quote without a ward requires new address review; consumed quote still returns its historical result", async () => {
  const pending = serviceFixture({ legacyAddress: true });
  await assert.rejects(
    pending.service.place(a, { quoteId: qId, requestKey: a }),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 409 &&
      JSON.stringify(e.getResponse()).includes("ADDRESS_INCOMPLETE"),
  );
  assert.equal(
    pending.calls.some((c) => /^(INSERT|UPDATE|DELETE)/.test(c.sql)),
    false,
  );
  const consumed = serviceFixture({ legacyAddress: true, placed: true });
  assert.equal(
    (await consumed.service.place(a, { quoteId: qId, requestKey: a })).status,
    "placed",
  );
});

test("multi-shop checkout cancel cannot leave a sibling order below voucher min_spend", async () => {
  const orderA = qId,
    orderB = "00000000-0000-4000-8000-000000000004",
    voucherId = "00000000-0000-4000-8000-000000000005";
  const cancelledIds: string[] = [];
  const makePool = (siblingStatus: string) =>
    ({
      connect: async () => ({
        async query(sql: string, args: unknown[] = []) {
          if (sql.startsWith("SELECT id FROM enab.account"))
            return { rows: [{ id: a }], rowCount: 1 };
          if (sql.startsWith("SELECT status,checkout_quote_id"))
            return {
              rows: [
                { status: "pending", checkout_quote_id: a, voucher_id: voucherId },
              ],
              rowCount: 1,
            };
          if (sql.startsWith("SELECT 1 FROM enab.shipment"))
            return { rows: [], rowCount: 0 };
          if (sql.includes("FROM enab.sales_order o"))
            return {
              rows: [
                {
                  id: orderA,
                  status: "pending",
                  voucher_id: voucherId,
                  handed_over: false,
                },
                {
                  id: orderB,
                  status: siblingStatus,
                  voucher_id: voucherId,
                  handed_over: siblingStatus === "shipping",
                },
              ],
              rowCount: 2,
            };
          if (sql.startsWith("SELECT id,shop_id,min_spend FROM enab.voucher"))
            return {
              rows: [{ id: voucherId, shop_id: null, min_spend: "200000" }],
              rowCount: 1,
            };
          if (sql.includes("AS eligible"))
            return { rows: [{ eligible: "100000" }], rowCount: 1 };
          if (sql.startsWith("UPDATE enab.sales_order SET status='cancelled'")) {
            cancelledIds.push(String(args[0]));
            return { rows: [], rowCount: 1 };
          }
          return { rows: [], rowCount: 0 };
        },
        release() {},
      }),
    }) as unknown as Pool;
  await new CommerceService(makePool("pending")).cancel(a, orderA, {
    reason: "Hủy cả lần mua",
  });
  assert.deepEqual(cancelledIds, [orderA, orderB]);
  await assert.rejects(
    new CommerceService(makePool("shipping")).cancel(a, orderA, {
      reason: "Hủy lẻ khi đơn kia đã gửi",
    }),
    (e: unknown) =>
      e instanceof HttpException &&
      e.getStatus() === 409 &&
      JSON.stringify(e.getResponse()).includes("VOUCHER_MIN_SPEND"),
  );
});
