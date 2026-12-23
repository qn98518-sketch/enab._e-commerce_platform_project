// Hosted Supabase, existing selected accounts only. All fixtures always ROLLBACK.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { CommerceService } from "../src/commerce";
import { FulfilmentService } from "../src/fulfilment";
import { InboxService } from "../src/inbox";
import { requireFulfilmentDatabase } from "../src/runtime-readiness";
const rejected = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
async function main() {
  const pool = createPool();
  await requireFulfilmentDatabase(pool).catch(async (e) => { await pool.end(); throw e; });
  const c = await pool.connect();
  let rollbackOrder: string | undefined,
    before: { stock: number; held: number },
    skuId: string | undefined;
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL statement_timeout='20s'");
    const owner = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active'",
      )
    ).rows[0]?.id;
    const reviewer = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active' AND enab.has_permission(id,'fulfilment.review',NULL)",
      )
    ).rows[0]?.id;
    assert.ok(
      owner && reviewer,
      "Existing approved owner and manual reviewer are required; never auto-grant",
    );
    const sku = (
      await c.query(
        "SELECT k.id,k.shop_id,k.price FROM enab.catalog k JOIN enab.shop s ON s.id=k.shop_id WHERE s.owner_id=$1 AND k.available>=1 ORDER BY k.id LIMIT 1",
        [owner],
      )
    ).rows[0];
    assert.ok(sku, "One existing sample SKU required");
    skuId = sku.id;
    before = (
      await c.query("SELECT stock,held FROM enab.sku WHERE id=$1", [sku.id])
    ).rows[0];
    const client = {
      query: async (text: string, args?: unknown[]) => {
        if (text.startsWith("BEGIN"))
          return c.query("SAVEPOINT fulfilment_request");
        if (text === "COMMIT")
          return c.query("RELEASE SAVEPOINT fulfilment_request");
        if (text === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT fulfilment_request");
          return c.query("RELEASE SAVEPOINT fulfilment_request");
        }
        try { return await c.query(text, args); } catch(e) {
          const error=e as {code?:string;message?:string};
          if(error.code==='42702')console.error(JSON.stringify({operation:text.match(/enab\.(\w+)/)?.[1],code:error.code,message:error.message}));
          throw e;
        }
      },
      release() {},
    };
    const scoped = { connect: async () => client } as unknown as Pool,
      commerce = new CommerceService(scoped),
      service = new FulfilmentService(scoped),
      inbox = new InboxService(scoped);
    const q = await commerce.preview(owner, {
      source: "buy_now",
      items: [{ skuId: sku.id, quantity: 1 }],
      recipient: {
        name: "UAT ROLLBACK ONLY",
        phone: "0000000000",
        city: "Hà Nội",
        ward: "Phường kiểm thử",
        address: "KHÔNG GIAO HÀNG, không commit",
      },
      delivery: "standard",
      method: "cod",
      code: "",
    });
    const placed = await commerce.place(owner, {
      quoteId: q.id,
      requestKey: randomUUID(),
    });
    assert.equal(placed.status, "placed");
    if (placed.status !== "placed") throw Error("Unexpected quote change");
    const order = placed.orders[0];
    rollbackOrder = order.id;
    assert.equal(order.paymentStatus, "unpaid");
    const cmd = {
      requestKey: randomUUID(),
      expectedStatus: "pending",
      target: "confirmed",
      reason: "Rollback fixture",
      carrier: "",
      tracking: "",
    };
    await assert.rejects(
      () => service.command(reviewer, order.id, cmd),
      rejected(403),
    );
    await service.command(owner, order.id, cmd);
    await service.command(owner, order.id, cmd);
    await assert.rejects(
      () => service.command(owner, order.id, { ...cmd, target: "processing" }),
      rejected(409),
    );
    await assert.rejects(
      () =>
        service.command(owner, order.id, {
          ...cmd,
          requestKey: randomUUID(),
          target: "processing",
        }),
      rejected(409),
    );
    await service.command(owner, order.id, {
      ...cmd,
      requestKey: randomUUID(),
      expectedStatus: "confirmed",
      target: "processing",
    });
    const ship = {
      ...cmd,
      requestKey: randomUUID(),
      expectedStatus: "processing",
      target: "shipping",
      carrier: "UAT rollback",
      tracking: randomUUID(),
    };
    await service.command(owner, order.id, ship);
    await service.command(owner, order.id, ship);
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.shipment WHERE order_id=$1",
          [order.id],
        )
      ).rows[0].n,
      1,
    );
    assert.equal(
      (await c.query("SELECT stock FROM enab.sku WHERE id=$1", [sku.id]))
        .rows[0].stock,
      before.stock - 1,
    );
    const body = {
      requestKey: randomUUID(),
      kind: "delivery",
      amount: null,
      reference: "UAT-DELIVERY",
      occurredAt: new Date().toISOString(),
      note: "Fixture rollback only, no fulfilment or money",
      fileName: "fixture.pdf",
      mimeType: "application/pdf",
      base64: Buffer.from("%PDF-1.7 fixture").toString("base64"),
    };
    const proof = await service.submit(owner, order.id, body);
    assert.deepEqual(await service.submit(owner, order.id, body), proof);
    assert.equal(
      (await service.list(owner, { shopId: sku.shop_id })).items.find(
        (o) => o.id === order.id,
      )?.proofs.length,
      1,
      "RLS must allow authorized proof metadata",
    );
    assert.ok(
      (await service.reviewQueue(reviewer, {})).items.some(
        (p) => p.id === proof.id,
      ),
    );
    await service.file(owner, proof.id);
    await service.file(reviewer, proof.id);
    await assert.rejects(
      () =>
        service.decide(owner, proof.id, {
          decision: "approved",
          reason: "Self review blocked",
        }),
      rejected(403),
    );
    await service.decide(reviewer, proof.id, {
      decision: "approved",
      reason: "Fixture delivery independently checked",
    });
    await service.decide(reviewer, proof.id, {
      decision: "approved",
      reason: "Fixture delivery independently checked",
    });
    assert.equal(
      (
        await c.query("SELECT status FROM enab.sales_order WHERE id=$1", [
          order.id,
        ])
      ).rows[0].status,
      "delivered",
    );
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.payment WHERE order_id=$1",
          [order.id],
        )
      ).rows[0].n,
      0,
      "Delivery never means paid",
    );
    const cod = {
      ...body,
      requestKey: randomUUID(),
      kind: "cod_receipt",
      amount: order.total,
      reference: "UAT-COD",
      occurredAt: new Date().toISOString(),
    };
    await assert.rejects(
      () =>
        service.submit(owner, order.id, { ...cod, amount: order.total - 1 }),
      rejected(400),
    );
    const declined = await service.submit(owner, order.id, cod);
    await service.decide(reviewer, declined.id, {
      decision: "rejected",
      reason: "Fixture rejection/resubmit test",
    });
    const paid = await service.submit(owner, order.id, {
      ...cod,
      requestKey: randomUUID(),
      reference: "UAT-COD-RESUBMIT",
    });
    await service.decide(reviewer, paid.id, {
      decision: "approved",
      reason: "Fixture exact full COD amount independently checked",
    });
    await service.decide(reviewer, paid.id, {
      decision: "approved",
      reason: "Fixture exact full COD amount independently checked",
    });
    const payments = await c.query(
      "SELECT amount,status FROM enab.payment WHERE order_id=$1",
      [order.id],
    );
    assert.equal(payments.rows.length, 1);
    assert.equal(Number(payments.rows[0].amount), order.total);
    assert.equal(payments.rows[0].status, "succeeded");
    assert.equal(
      (
        await c.query("SELECT status FROM enab.sales_order WHERE id=$1", [
          order.id,
        ])
      ).rows[0].status,
      "completed",
    );
    await inbox.notices(owner, {});
    const n = (
      await c.query(
        "SELECT count(*)::int AS n FROM enab.notification WHERE recipient_id=$1 AND CASE WHEN event_key LIKE 'outbox:%' THEN body::jsonb->>'orderId' END=$2",
        [owner, order.id],
      )
    ).rows[0].n;
    assert.ok(n > 0);
    await inbox.notices(owner, {});
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.notification WHERE recipient_id=$1 AND CASE WHEN event_key LIKE 'outbox:%' THEN body::jsonb->>'orderId' END=$2",
          [owner, order.id],
        )
      ).rows[0].n,
      n,
      "Outbox repeat must not duplicate",
    );
    assert.equal(
      (
        await c.query(
          "SELECT has_table_privilege(current_user,'enab.payment','INSERT') AS allowed",
        )
      ).rows[0].allowed,
      false,
      "No new direct payment-write grant",
    );
    await c.query("ROLLBACK");
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.sales_order WHERE id=$1",
          [order.id],
        )
      ).rows[0].n,
      0,
    );
    assert.deepEqual(
      (await c.query("SELECT stock,held FROM enab.sku WHERE id=$1", [sku.id]))
        .rows[0],
      before,
    );
    console.log(
      "Passed hosted fulfilment rollback: permissions, RLS/file, idempotent transitions, one parcel, stock, delivery unpaid, self-review denial, wrong COD amount, reject/resubmit, one payment/completion, outbox no duplicate. All fixtures rolled back.",
    );
  } finally {
    try {
      await c.query("ROLLBACK");
    } finally {
      c.release();
      await pool.end();
    }
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({
      message: "Fulfilment rollback check failed",
      status: e instanceof HttpException ? e.getStatus() : undefined,
      code: (e as { code?: string }).code,
    }),
  );
  process.exitCode = 1;
});
