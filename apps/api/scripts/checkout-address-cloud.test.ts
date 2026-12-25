// Integration against hosted Supabase; all business changes remain inside an outer rollback.
// Does not send email, dispatch outbox, grant roles or create Auth identities.
// PostgreSQL sequences may have gaps after rolled-back order creation; never reset them.
import "reflect-metadata";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import { createPool } from "../src/database";
import { accountController } from "../src/account";
import type { AuthRequest } from "../src/auth-context";
import { CommerceService } from "../src/commerce";
async function main() {
  const pool = createPool(),
    c = await pool.connect();
  let createdAddress = "",
    quoteIds: string[] = [];
  try {
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await c.query("SET LOCAL statement_timeout='20s'");
    await c.query("SET LOCAL lock_timeout='5s'");
    const actor = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)=lower($1) AND status='active' AND enab.has_permission(id,'order.place',id)",
        ["qn98518@gmail.com"],
      )
    ).rows[0]?.id;
    assert.ok(actor, "Existing user-selected test buyer is required");
    const sku = (
      await c.query(
        "SELECT id FROM enab.catalog WHERE available>=1 ORDER BY id LIMIT 1",
      )
    ).rows[0]?.id;
    assert.ok(sku, "One public in-stock SKU is required");
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN"))
          return c.query("SAVEPOINT address_request");
        if (sql === "COMMIT")
          return c.query("RELEASE SAVEPOINT address_request");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT address_request");
          return c.query("RELEASE SAVEPOINT address_request");
        }
        return c.query(sql, args);
      },
      release() {},
    };
    // Account GET normally uses a pool; queue its parallel reads on the single
    // outer-transaction connection to avoid concurrent client.query calls.
    let reads: Promise<unknown> = Promise.resolve();
    const requestPool = {
      connect: async () => client,
      query: (sql: string, args?: unknown[]) => {
        const next = reads.then(() => c.query(sql, args));
        reads = next.then(
          () => undefined,
          () => undefined,
        );
        return next;
      },
    } as unknown as Pool;
    const controller = new (accountController(requestPool))(),
      service = new CommerceService(requestPool);
    const req = {
      auth: { id: actor, preferences: {}, user: {} },
    } as AuthRequest;
    const address = {
      recipient: "[ROLLBACK QA] Người nhận",
      phone: "0900000000",
      city: "Hà Nội",
      ward: "Phường kiểm thử",
      detail: "Địa chỉ chỉ tồn tại trong transaction rollback",
      isDefault: false,
    };
    const added = await controller.add(req, address);
    createdAddress = added.id;
    const account = await controller.get(req);
    assert.equal(
      account.addresses.find((a: { id: string }) => a.id === createdAddress)
        ?.ward,
      address.ward,
    );

    const read = () =>
      c.query(
        "SELECT ward_name,is_default FROM enab.address WHERE id=$1 AND account_id=$2",
        [createdAddress, actor],
      );
    assert.equal((await read()).rows[0].ward_name, address.ward);
    assert.equal((await read()).rows[0].is_default, false);
    const input = {
      source: "buy_now",
      items: [{ skuId: sku, quantity: 1 }],
      addressId: createdAddress,
      recipient: {
        name: address.recipient,
        phone: address.phone,
        city: address.city,
        ward: address.ward,
        address: address.detail,
      },
      delivery: "standard",
      method: "cod",
      code: "",
    };
    const first = await service.preview(actor, input);
    quoteIds.push(first.id);
    const updated = {
      ...address,
      ward: "Phường thay đổi",
      phone: "0911111111",
      isDefault: true,
    };
    await controller.updateAddress(req, createdAddress, updated);
    await assert.rejects(
      service.place(actor, {
        quoteId: first.id,
        requestKey: crypto.randomUUID(),
      }),
      (e: unknown) =>
        e instanceof HttpException &&
        e.getStatus() === 409 &&
        JSON.stringify(e.getResponse()).includes("ADDRESS_CHANGED"),
    );
    const fresh = {
      ...input,
      recipient: {
        ...input.recipient,
        ward: updated.ward,
        phone: updated.phone,
      },
    };
    const second = await service.preview(actor, fresh);
    quoteIds.push(second.id);
    const express = await service.preview(actor, {
      ...fresh,
      delivery: "express",
    });
    quoteIds.push(express.id);
    assert.equal(express.total - second.total, 15000);
    const placed = await service.place(actor, {
      quoteId: second.id,
      requestKey: crypto.randomUUID(),
    });
    assert.equal(placed.status, "placed");
    if (placed.status !== "placed")
      throw Error("Expected placed rollback order");
    const snapshot = structuredClone(placed.orders);
    assert.equal(snapshot[0].recipient.ward, updated.ward);
    assert.equal(snapshot[0].paymentStatus, "unpaid");
    await controller.updateAddress(req, createdAddress, {
      ...updated,
      recipient: "[ROLLBACK QA] Changed after order",
      ward: "Phường sửa sau khi đặt",
    });
    assert.deepEqual(await service.state(actor, second.id), {
      status: "placed",
      checkoutId: second.id,
      orders: snapshot,
    });
    await controller.removeAddress(req, createdAddress);
    assert.equal((await read()).rowCount, 0);
    assert.deepEqual(await service.state(actor, second.id), {
      status: "placed",
      checkoutId: second.id,
      orders: snapshot,
    });
    console.log(
      JSON.stringify({
        checkoutAddressCloud: "passed",
        wardPersistence: true,
        explicitDefault: true,
        staleQuoteRejected: true,
        newShippingQuote: true,
        codSnapshot: true,
        editDeleteCannotChangeOldOrder: true,
        writes: "outer_transaction_rollback",
      }),
    );
  } finally {
    try {
      await c.query("ROLLBACK");
      if (createdAddress)
        assert.equal(
          (
            await c.query("SELECT id FROM enab.address WHERE id=$1", [
              createdAddress,
            ])
          ).rowCount,
          0,
        );
      if (quoteIds.length)
        assert.equal(
          (
            await c.query(
              "SELECT id FROM enab.checkout_quote WHERE id=ANY($1::uuid[])",
              [quoteIds],
            )
          ).rowCount,
          0,
        );
    } finally {
      c.release();
      await pool.end();
    }
  }
}
main().catch((e: unknown) => {
  console.error(
    "Checkout address cloud test failed",
    e instanceof assert.AssertionError
      ? e.message
      : e instanceof HttpException
        ? JSON.stringify(e.getResponse())
        : {
            code: (e as { code?: string }).code,
            stage: "runtime; no credentials printed",
          },
  );
  process.exitCode = 1;
});
