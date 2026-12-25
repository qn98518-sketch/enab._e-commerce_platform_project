import "reflect-metadata";
import assert from "node:assert/strict";
import test from "node:test";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import {
  sharedCartStatus,
  sharedInviteInput,
  sharedAddInput,
  sharedChangeInput,
  sharedRevisionInput,
  sharedEmptyInput,
} from "@enab/shared/shared-cart";
import { checkoutInput } from "@enab/shared/checkout";
import { SharedCartService } from "../src/shared-cart";
import { CommerceService } from "../src/commerce";
import type { SharedRow } from "../src/shared-cart-access";
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const owner = id(1),
  helper = id(2),
  invite = id(3),
  cart = id(4),
  sku = id(5);
const now = new Date("2026-12-20T10:00:00Z");
const rejected = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
function row(patch: Partial<SharedRow> = {}): SharedRow {
  return {
    id: invite,
    cart_id: cart,
    owner_id: owner,
    email: "helper@example.invalid",
    helper_id: helper,
    invited_at: new Date(now.getTime() - 3600000),
    invite_until: new Date(now.getTime() + 23 * 3600000),
    expires_at: new Date(now.getTime() + 29 * 86400000),
    accepted_at: new Date(now.getTime() - 1800000),
    revoked_at: null,
    owner_name: "Owner fixture",
    owner_status: "active",
    cart_status: "open",
    revision: 2,
    submitted_revision: null,
    approved_revision: null,
    completed_checkout_id: null,
    completed_by: null,
    now,
    ...patch,
  };
}
function fixture(
  patch: Partial<SharedRow> = {},
  options: { missing?: boolean; noticeError?: boolean } = {},
) {
  const queries: { sql: string; values?: unknown[] }[] = [],
    item = {
      skuId: sku,
      productId: sku,
      shopId: id(6),
      shopName: "Shop",
      name: "Public product",
      variant: null,
      image: null,
      unitPrice: 10000,
      available: 5,
      purchasable: true,
      quantity: 1,
      selected: true,
    };
  const c = {
    query: async (sql: string, values?: unknown[]) => {
      queries.push({ sql, values });
      if (sql.includes("FROM enab.cart_invite i JOIN enab.cart c"))
        return {
          rowCount: options.missing ? 0 : 1,
          rows: options.missing ? [] : [row(patch)],
        };
      if (sql.includes("SELECT id,email FROM enab.cart_invite"))
        return {
          rowCount: 1,
          rows: [{ id: invite, email: "helper@example.invalid" }],
        };
      if (sql.startsWith("SELECT id FROM enab.account"))
        return { rowCount: 1, rows: [{ id: owner }] };
      if (sql.includes("INSERT INTO enab.notification") && options.noticeError)
        throw { code: "08006" };
      if (sql.includes("JOIN enab.cart_item ci"))
        return { rowCount: 1, rows: [item] };
      if (sql.includes("count(*)")) return { rowCount: 1, rows: [{ n: 1 }] };
      if (sql.includes("SELECT quantity FROM enab.cart_item"))
        return { rowCount: 1, rows: [{ quantity: 1 }] };
      return { rowCount: 1, rows: [] };
    },
    release() {},
  };
  const pool = { connect: async () => c } as unknown as Pool;
  return {
    service: new SharedCartService(pool),
    commerce: new CommerceService(pool),
    queries,
  };
}
test("GC01/02/07: fixed 24h pending acceptance and 30d grant boundaries; accepted grant survives invite deadline", () => {
  const base = {
    cartStatus: "open",
    revokedAt: null,
    acceptedAt: null,
    inviteUntil: "2026-12-21T00:00:00Z",
    expiresAt: "2027-01-19T00:00:00Z",
    revision: 1,
    approvedRevision: null,
  };
  assert.equal(
    sharedCartStatus(base, Date.parse(base.inviteUntil) - 1),
    "pending",
  );
  assert.equal(sharedCartStatus(base, Date.parse(base.inviteUntil)), "expired");
  assert.equal(
    sharedCartStatus(
      { ...base, acceptedAt: "accepted" },
      Date.parse(base.inviteUntil) + 1,
    ),
    "active",
  );
  assert.equal(
    sharedCartStatus(
      { ...base, acceptedAt: "accepted" },
      Date.parse(base.expiresAt),
    ),
    "expired",
  );
  assert.equal(
    sharedCartStatus(
      { ...base, acceptedAt: "accepted", revokedAt: now },
      now.getTime(),
    ),
    "revoked",
  );
  assert.equal(
    sharedCartStatus(
      { ...base, acceptedAt: "accepted", ownerActive: false },
      now.getTime(),
    ),
    "revoked",
  );
  assert.equal(
    sharedCartStatus(
      {
        ...base,
        acceptedAt: "accepted",
        cartStatus: "review",
        approvedRevision: 1,
      },
      now.getTime(),
    ),
    "approved",
  );
  assert.equal(
    sharedCartStatus(
      {
        ...base,
        acceptedAt: "accepted",
        cartStatus: "review",
        approvedRevision: 0,
      },
      now.getTime(),
    ),
    "review",
  );
});
test("strict inputs reject forged owner/helper/expiry, invalid quantities and unsupported checkout scopes", () => {
  assert.equal(
    sharedInviteInput.safeParse({
      email: "helper@example.invalid",
      requestKey: id(8),
      ownerId: owner,
    }).success,
    false,
  );
  assert.equal(
    sharedInviteInput.safeParse({
      email: "helper@example.invalid",
      requestKey: id(8),
      expiresAt: "later",
    }).success,
    false,
  );
  assert.equal(sharedEmptyInput.safeParse({ helperId: helper }).success, false);
  for (const q of [0, -1, 1.5, 1000])
    assert.equal(
      sharedAddInput.safeParse({ revision: 2, skuId: sku, quantity: q })
        .success,
      false,
    );
  assert.equal(
    sharedChangeInput.safeParse({ revision: 2, quantity: 1, selected: false })
      .success,
    false,
  );
  assert.equal(sharedRevisionInput.safeParse({ revision: -1 }).success, false);
  const base = {
    source: "shared",
    sharedInviteId: invite,
    sharedRevision: 2,
    recipient: {
      name: "Buyer",
      phone: "0900000000",
      city: "City",
      ward: "Phường kiểm thử",
      address: "Fixture",
    },
    delivery: "standard",
    method: "cod",
    code: "",
  };
  assert.equal(checkoutInput.safeParse(base).success, true);
  assert.equal(
    checkoutInput.safeParse({ ...base, sharedRevision: undefined }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({ ...base, source: "personal" }).success,
    false,
  );
  assert.equal(
    checkoutInput.safeParse({ ...base, items: [{ skuId: sku, quantity: 1 }] })
      .success,
    false,
  );
});
test("GC04: helper projection contains only shared merchandise and no recipient/payment/order data", async () => {
  const f = fixture();
  const data = await f.service.get(helper, invite);
  assert.equal(data.role, "helper");
  assert.equal(data.lines.length, 1);
  assert.equal(data.subtotal, 10000);
  assert.equal(data.completion, null);
  for (const key of [
    "recipient",
    "addresses",
    "paymentMethods",
    "orders",
    "owner_id",
    "request_key",
    "preferences",
  ])
    assert.equal(key in data, false);
  assert.equal(
    f.queries.some(
      (q) =>
        q.sql.includes("FROM enab.address") ||
        q.sql.includes("FROM enab.sales_order"),
    ),
    false,
  );
});
test("GC02/04/07: pending invitee and former helper cannot read shared merchandise", async () => {
  for (const patch of [
    { accepted_at: null, helper_id: null },
    { revoked_at: now },
    { expires_at: new Date(now.getTime() - 1) },
    {
      cart_status: "completed",
      completed_checkout_id: id(9),
      completed_by: owner,
    },
  ]) {
    const f = fixture(patch);
    const data = await f.service.get(helper, invite);
    assert.equal(data.lines.length, 0);
    assert.equal(data.completion, null);
    assert.equal(
      f.queries.some((q) => q.sql.includes("JOIN enab.cart_item ci")),
      false,
    );
  }
  const f = fixture({}, { missing: true });
  await assert.rejects(f.service.get(id(11), invite), rejected(404));
});
test("GC04/06: helper cannot approve, reopen, revoke, create shared quote or submit forged accept actor", async () => {
  for (const action of ["approve", "resume", "revoke"] as const) {
    const f = fixture({ cart_status: "review", submitted_revision: 2 });
    await assert.rejects(
      f.service.action(
        helper,
        invite,
        action,
        action === "revoke" ? {} : { revision: 2 },
      ),
      rejected(403),
    );
    assert.equal(
      f.queries.some((q) => q.sql.startsWith("UPDATE")),
      false,
    );
  }
  const f = fixture({
    cart_status: "review",
    submitted_revision: 2,
    approved_revision: 2,
  });
  await assert.rejects(
    f.commerce.preview(helper, {
      source: "shared",
      sharedInviteId: invite,
      sharedRevision: 2,
      recipient: {
        name: "Helper",
        phone: "0900000000",
        city: "City",
        ward: "Phường kiểm thử",
        address: "Fixture",
      },
      delivery: "standard",
      method: "cod",
      code: "",
    }),
    rejected(403),
  );
  assert.equal(
    f.queries.some((q) => q.sql.includes("INSERT INTO enab.checkout_quote")),
    false,
  );
  await assert.rejects(
    async () => f.service.action(helper, invite, "accept", { helperId: owner }),
    rejected(400),
  );
});
test("GC03/05/07: stale, unaccepted, handed-off, revoked or expired writes cannot reach cart items", async () => {
  for (const patch of [
    { revision: 3 },
    { accepted_at: null, helper_id: null },
    { cart_status: "review", submitted_revision: 2 },
    { revoked_at: now },
    { expires_at: new Date(now.getTime() - 1) },
  ]) {
    const f = fixture(patch);
    await assert.rejects(
      f.service.mutate(
        helper,
        invite,
        sku,
        { revision: 2, quantity: 2 },
        "change",
      ),
      rejected(409),
    );
    assert.equal(
      f.queries.some(
        (q) =>
          q.sql.startsWith("INSERT INTO enab.cart_item") ||
          q.sql.startsWith("UPDATE enab.cart_item") ||
          q.sql.startsWith("DELETE FROM enab.cart_item"),
      ),
      false,
    );
  }
});
test("GC01: retry returns the same invitation/deadlines; notification failure does not discard the invitation", async () => {
  const f = fixture(
    { accepted_at: null, helper_id: null },
    { noticeError: true },
  );
  const value = await f.service.create(owner, {
    email: "HELPER@example.invalid",
    requestKey: id(8),
  });
  assert.equal(value.id, invite);
  assert.equal(value.noticeFailed, true);
  assert.equal(value.invitedAt, row().invited_at.toISOString());
  assert.equal(
    f.queries.some(
      (q) =>
        q.sql.startsWith("INSERT INTO enab.cart(") ||
        q.sql.startsWith("INSERT INTO enab.cart_invite"),
    ),
    false,
  );
  await assert.rejects(
    f.service.create(owner, {
      email: "other@example.invalid",
      requestKey: id(8),
    }),
    rejected(409),
  );
});
