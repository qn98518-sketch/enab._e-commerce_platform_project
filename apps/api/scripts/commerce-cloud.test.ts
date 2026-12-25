// Supabase runtime role only. Every fixture, order, reservation and quote is rolled back.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { CommerceService } from "../src/commerce";
import { HttpException } from "@nestjs/common";
import {
  percentDiscount,
  type CheckoutInput,
  type CheckoutQuote,
} from "@enab/shared/checkout";
async function main() {
  const pool = createPool(),
    c = await pool.connect();
  try {
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await c.query("SET LOCAL statement_timeout='20s'");
    const actor = (
      await c.query(
        "SELECT id FROM enab.account WHERE status='active' AND lower(email)=lower($1) AND enab.has_permission(id,'order.place',id)",
        ["qn98518@gmail.com"],
      )
    ).rows[0]?.id;
    assert.ok(actor, "The existing user-selected test buyer is required");
    const skus = (
      await c.query(
        "SELECT id,price,available,shop_id FROM enab.catalog WHERE available>=3 ORDER BY shop_id,id LIMIT 3",
      )
    ).rows;
    assert.ok(skus.length >= 2, "Two existing SKUs required");
    const client = {
      async query(text: string, args?: unknown[]) {
        if (text.startsWith("BEGIN"))
          return c.query("SAVEPOINT commerce_request");
        if (text === "COMMIT")
          return c.query("RELEASE SAVEPOINT commerce_request");
        if (text === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT commerce_request");
          return c.query("RELEASE SAVEPOINT commerce_request");
        }
        try {
          return await c.query(text, args);
        } catch (e) {
          const error = e as { code?: string; message?: string };
          console.error(
            JSON.stringify({
              sqlOperation: text.split(/\s+/)[0],
              table: text.match(/(?:FROM|INTO|UPDATE)\s+(enab\.\w+)/)?.[1],
              code: error.code,
              permission: error.message?.match(
                /permission denied for (?:table|sequence|function) [\w.]+/,
              )?.[0],
            }),
          );
          throw e;
        }
      },
      release() {},
    };
    const service = new CommerceService({
      connect: async () => client,
    } as unknown as Pool);
    const before = (
      await c.query("SELECT stock,held FROM enab.sku WHERE id=$1", [skus[0].id])
    ).rows[0];
    // Isolate the user's pre-existing cart inside the outer rollback, never delete it permanently.
    let isolatedCart = await service.cart(actor);
    for (const entry of isolatedCart.lines)
      isolatedCart = await service.change(
        actor,
        entry.skuId,
        { revision: isolatedCart.revision },
        true,
      );
    let cart = await service.add(actor, { skuId: skus[0].id, quantity: 1 });
    cart = await service.add(actor, { skuId: skus[0].id, quantity: 1 });
    assert.equal(cart.lines.find((l) => l.skuId === skus[0].id)?.quantity, 2);
    cart = await service.add(actor, { skuId: skus[1].id, quantity: 1 });
    cart = await service.change(actor, skus[1].id, {
      revision: cart.revision,
      selected: false,
    });
    await assert.rejects(
      service.change(actor, skus[0].id, {
        revision: cart.revision - 1,
        quantity: 1,
      }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
    );
    const input: CheckoutInput = {
      source: "personal",
      recipient: {
        name: "Kiểm thử rollback",
        phone: "0900000000",
        city: "Hà Nội",
        ward: "Phường kiểm thử",
        address: "Địa chỉ fixture không lưu sau kiểm thử",
      },
      delivery: "standard",
      method: "cod",
      code: "",
    };
    await assert.rejects(
      service.preview(actor, { ...input, code: "DOES_NOT_EXIST" }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 400,
    );
    const q = await service.preview(actor, { ...input, code: "ENAB10" });
    assert.equal(q.subtotal, Number(skus[0].price) * 2);
    assert.equal(q.discount, percentDiscount(q.subtotal, 10, 30000));
    assert.equal(q.total, q.subtotal - q.discount + 25000);
    const key = randomUUID(),
      placed = await service.place(actor, { quoteId: q.id, requestKey: key });
    assert.equal(placed.status, "placed");
    if (placed.status !== "placed") throw Error("Unexpected changed quote");
    assert.equal(placed.orders.length, 1);
    assert.equal(placed.orders[0].method, "cod");
    assert.equal(placed.orders[0].paymentStatus, "unpaid");
    const again = await service.place(actor, {
      quoteId: q.id,
      requestKey: key,
    });
    assert.equal(again.status, "placed");
    assert.deepEqual(
      (again as typeof placed).orders.map((o) => o.id),
      placed.orders.map((o) => o.id),
    );
    await assert.rejects(
      service.preview(actor, {
        ...input,
        source: "buy_now",
        items: [{ skuId: skus[0].id, quantity: 1 }],
        code: "ENAB10",
      }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 400,
    );
    assert.equal(
      (await service.cart(actor)).lines.find((l) => l.skuId === skus[0].id),
      undefined,
    );
    assert.equal(
      (await service.cart(actor)).lines.find((l) => l.skuId === skus[1].id)
        ?.selected,
      false,
    );
    const after = (
      await c.query("SELECT held FROM enab.sku WHERE id=$1", [skus[0].id])
    ).rows[0];
    assert.equal(after.held, before.held + 2);
    const other = (
      await c.query(
        "SELECT id FROM enab.account WHERE status='active' AND id<>$1 ORDER BY id LIMIT 1",
        [actor],
      )
    ).rows[0]?.id;
    if (other)
      await assert.rejects(
        service.state(other, q.id),
        (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
      );
    await service.cancel(actor, placed.orders[0].id, {
      reason: "Kiểm thử hoàn tồn — outer rollback",
    });
    assert.equal(
      (await c.query("SELECT held FROM enab.sku WHERE id=$1", [skus[0].id]))
        .rows[0].held,
      before.held,
    );
    assert.equal(
      (
        await c.query("SELECT status FROM enab.voucher_use WHERE order_id=$1", [
          placed.orders[0].id,
        ])
      ).rows[0].status,
      "released",
    );
    const afterCancel = await service.preview(actor, {
      ...input,
      source: "buy_now",
      items: [{ skuId: skus[0].id, quantity: 1 }],
      code: "ENAB10",
    });
    assert.ok(
      afterCancel.discount > 0,
      "Cancelled checkout must release the voucher allowance",
    );
    const ownOrderCount = async () =>
      Number(
        (
          await c.query(
            "SELECT count(*) n FROM enab.sales_order WHERE buyer_id=$1",
            [actor],
          )
        ).rows[0].n,
      );
    const countBeforeRepricing = await ownOrderCount();
    const insertSnapshot = async (snapshot: CheckoutQuote) => {
      await c.query(
        "INSERT INTO enab.checkout_quote(id,buyer_id,snapshot,created_at,expires_at) VALUES($1,$2,$3,$4,$5)",
        [
          snapshot.id,
          actor,
          JSON.stringify(snapshot),
          snapshot.createdAt,
          snapshot.expiresAt,
        ],
      );
    };
    const stale = structuredClone(afterCancel);
    stale.id = randomUUID();
    stale.groups[0].lines[0].unitPrice += 100;
    stale.groups[0].lines[0].lineTotal += 100;
    stale.subtotal += 100;
    stale.discount = percentDiscount(stale.subtotal, 10, 30000);
    stale.total = stale.subtotal - stale.discount + stale.shipping;
    Object.assign(stale.groups[0], {
      subtotal: stale.subtotal,
      discount: stale.discount,
      total: stale.total,
    });
    stale.groups[0].lines[0].discount = stale.discount;
    await insertSnapshot(stale);
    const repriced = await service.place(actor, {
      quoteId: stale.id,
      requestKey: randomUUID(),
    });
    assert.equal(repriced.status, "changed");
    if (repriced.status !== "changed")
      throw Error("Repricing must require explicit confirmation");
    assert.ok(repriced.changes.some((message) => message.includes("giá đổi")));
    assert.equal(await ownOrderCount(), countBeforeRepricing);
    const expired = structuredClone(afterCancel);
    expired.id = randomUUID();
    expired.createdAt = new Date(Date.now() - 1200000).toISOString();
    expired.expiresAt = new Date(Date.now() - 600000).toISOString();
    await insertSnapshot(expired);
    const expiry = await service.place(actor, {
      quoteId: expired.id,
      requestKey: randomUUID(),
    });
    assert.equal(expiry.status, "changed");
    if (expiry.status !== "changed")
      throw Error("Expired quotes must be refreshed");
    assert.ok(expiry.changes.some((message) => message.includes("hết hạn")));
    assert.equal(await ownOrderCount(), countBeforeRepricing);
    await c.query("UPDATE enab.sku SET held=stock WHERE id=$1", [skus[0].id]);
    const unavailable = await service.preview(actor, {
      ...input,
      source: "buy_now",
      items: [{ skuId: skus[0].id, quantity: 1 }],
    });
    assert.equal(unavailable.canConfirm, false);
    const noStock = await service.place(actor, {
      quoteId: unavailable.id,
      requestKey: randomUUID(),
    });
    assert.equal(noStock.status, "changed");
    assert.equal(await ownOrderCount(), countBeforeRepricing);
    await c.query("UPDATE enab.sku SET held=$2 WHERE id=$1", [
      skus[0].id,
      before.held,
    ]);
    await assert.rejects(
      service.preview(actor, {
        ...input,
        source: "buy_now",
        items: [{ skuId: skus[0].id, quantity: 1 }],
        addressId: randomUUID(),
      }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
    );
    console.log(
      JSON.stringify({
        cloudCommerce: "passed",
        cartMerge: true,
        unselectedPreserved: true,
        revisionGuard: true,
        codUnpaid: true,
        idempotency: true,
        orderReload: true,
        ownerScope: !!other,
        cancelReleasesStock: true,
        voucherCapAndQuota: true,
        cancelReleasesVoucher: true,
        repricingRequiresConsent: true,
        expiredQuoteRequiresConsent: true,
        noStockNoOrders: true,
        addressRecheck: true,
        multiShopFixture:
          new Set(skus.map((s) => s.shop_id)).size > 1
            ? "available"
            : "not_available_single_public_shop",
        writes: "rollback_in_finally",
      }),
    );
  } finally {
    await c.query("ROLLBACK");
    c.release();
    await pool.end();
  }
}
main().catch((e: unknown) => {
  console.error(
    "Commerce cloud test failed:",
    e instanceof assert.AssertionError
      ? e.message
      : e instanceof HttpException
        ? JSON.stringify(e.getResponse())
        : {
            code: (e as { code?: string }).code,
            stage: "runtime SQL/permissions; no credentials printed",
          },
  );
  process.exitCode = 1;
});
