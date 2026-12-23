// Real hosted Supabase/runtime integration. Every business fixture always ROLLBACK.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { HttpException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import sharp from "sharp";
import { createPool } from "../src/database";
import { BuyerService } from "../src/buyer";
import { CommerceService } from "../src/commerce";
import { FulfilmentService } from "../src/fulfilment";
import { requireRuntimeDatabase } from "../src/runtime-readiness";
const rejected = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
let step = "readiness";
async function main() {
  const pool = createPool();
  let c: PoolClient | undefined;
  try {
    await requireRuntimeDatabase(pool);
    c = await pool.connect();
    const db = c;
    await db.query("BEGIN");
    await db.query("SET LOCAL statement_timeout='20s'");
    const owner = (
      await db.query(
        "SELECT id FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active'",
      )
    ).rows[0]?.id;
    const reviewer = (
      await db.query(
        "SELECT id FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active' AND enab.has_permission(id,'fulfilment.review',NULL)",
      )
    ).rows[0]?.id;
    assert.ok(
      owner && reviewer,
      "Use only the existing selected accounts; never auto-grant roles",
    );
    const sku = (
      await db.query(
        "SELECT k.id,k.shop_id FROM enab.catalog k JOIN enab.shop s ON s.id=k.shop_id WHERE s.owner_id=$1 AND k.available>=2 ORDER BY k.id LIMIT 1",
        [owner],
      )
    ).rows[0];
    assert.ok(sku);
    const before = (
      await db.query("SELECT stock,held,price,code FROM enab.sku WHERE id=$1", [
        sku.id,
      ])
    ).rows[0];
    const adapter = {
      query: async (sql: string, args?: unknown[]) => {
        if (sql.startsWith("BEGIN")) return db.query("SAVEPOINT buyer_request");
        if (sql === "COMMIT")
          return db.query("RELEASE SAVEPOINT buyer_request");
        if (sql === "ROLLBACK") {
          await db.query("ROLLBACK TO SAVEPOINT buyer_request");
          return db.query("RELEASE SAVEPOINT buyer_request");
        }
        try {
          return await db.query(sql, args);
        } catch (e) {
          console.error(
            JSON.stringify({
              step,
              dbCode: (e as any).code,
              message: (e as any).message,
            }),
          );
          throw e;
        }
      },
      release() {},
    };
    const scoped = { connect: async () => adapter } as unknown as Pool,
      commerce = new CommerceService(scoped),
      fulfilment = new FulfilmentService(scoped),
      buyer = new BuyerService(scoped);
    step = "checkout snapshot";
    const quote = await commerce.preview(owner, {
      source: "buy_now",
      items: [{ skuId: sku.id, quantity: 2 }],
      recipient: {
        name: "BUY08 ROLLBACK ONLY",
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
      quoteId: quote.id,
      requestKey: randomUUID(),
    });
    assert.equal(placed.status, "placed");
    if (placed.status !== "placed") throw Error("Quote changed");
    const order = placed.orders[0],
      item = order.lines[0].id!;
    assert.ok(item);
    assert.equal(order.lines[0].code, before.code);
    assert.equal((await buyer.detail(owner, order.id)).canCancel, true);
    await assert.rejects(
      buyer.review(owner, item, {
        stars: 5,
        body: "Chưa nhận hàng",
        version: 0,
      }),
      rejected(409),
    );
    await assert.rejects(
      buyer.open(owner, {
        requestKey: randomUUID(),
        itemId: item,
        quantity: 1,
        reason: "Chưa giao hàng",
        detail: "",
        resolution: "return",
      }),
      rejected(409),
    );
    step = "independent real fulfilment";
    for (const [expectedStatus, target] of [
      ["pending", "confirmed"],
      ["confirmed", "processing"],
      ["processing", "shipping"],
    ])
      await fulfilment.command(owner, order.id, {
        requestKey: randomUUID(),
        expectedStatus,
        target,
        reason: "BUY08 rollback fixture",
        carrier: target === "shipping" ? "Rollback carrier" : "",
        tracking: target === "shipping" ? randomUUID() : "",
      });
    const proof = await fulfilment.submit(owner, order.id, {
      requestKey: randomUUID(),
      kind: "delivery",
      amount: null,
      reference: "BUY08-ROLLBACK",
      occurredAt: new Date().toISOString(),
      note: "No actual delivery, rollback test",
      fileName: "fixture.pdf",
      mimeType: "application/pdf",
      base64: Buffer.from("%PDF-1.7 rollback fixture").toString("base64"),
    });
    await fulfilment.decide(reviewer, proof.id, {
      decision: "approved",
      reason: "Independently checked rollback fixture",
    });
    step = "buyer reads and privacy";
    const detail = await buyer.detail(owner, order.id);
    assert.equal(detail.order.status, "delivered");
    assert.equal(detail.canCancel, false);
    assert.equal(detail.order.paymentStatus, "unpaid");
    assert.ok(detail.shipments[0].tracking);
    assert.ok(detail.events.some((e) => e.status === "delivered"));
    assert.ok(
      Math.abs(
        (Date.parse(detail.returnUntil!) - Date.parse(detail.deliveredAt!)) /
          86400000 -
          7,
      ) < 0.0001,
    );
    assert.ok(
      Math.abs(
        (Date.parse(detail.reviewUntil!) - Date.parse(detail.deliveredAt!)) /
          86400000 -
          30,
      ) < 0.0001,
    );
    const page = await buyer.page(owner, {
      q: "EN-" + order.number,
      status: "delivered",
    });
    assert.equal(page.total, 1);
    assert.equal(page.items[0].id, order.id);
    assert.equal(
      (await buyer.page(reviewer, { q: "EN-" + order.number })).total,
      0,
    );
    await assert.rejects(buyer.detail(reviewer, order.id), rejected(404));
    await assert.rejects(
      commerce.cancel(owner, order.id, { reason: "Sau bàn giao" }),
      rejected(409),
    );
    step = "one versioned eligible review";
    await buyer.review(owner, item, {
      stars: 4,
      body: "Rollback review",
      version: 0,
    });
    await buyer.review(owner, item, {
      stars: 4,
      body: "Rollback review",
      version: 0,
    });
    await buyer.review(owner, item, {
      stars: 5,
      body: "Edited rollback review",
      version: 1,
    });
    await assert.rejects(
      buyer.review(owner, item, {
        stars: 3,
        body: "Stale version",
        version: 1,
      }),
      rejected(409),
    );
    await assert.rejects(
      buyer.review(reviewer, item, {
        stars: 5,
        body: "Foreign review",
        version: 0,
      }),
      rejected(404),
    );
    const rr = await buyer.reviews(owner);
    assert.equal(rr.items.filter((r) => r.itemId === item).length, 1);
    assert.equal(rr.items.find((r) => r.itemId === item)!.version, 2);
    step = "private case and normalized evidence";
    const image = await sharp({
      create: { width: 4, height: 4, channels: 3, background: "#00594f" },
    })
      .png()
      .toBuffer();
    const input = {
      requestKey: randomUUID(),
      itemId: item,
      quantity: 1,
      reason: "Hàng cần kiểm tra",
      detail: "Chỉ thử trong transaction rollback",
      resolution: "return",
      file: {
        name: "fixture.png",
        mime: "image/png",
        data: image.toString("base64"),
      },
    };
    const opened = await buyer.open(owner, input);
    assert.deepEqual(await buyer.open(owner, input), opened);
    await assert.rejects(
      buyer.open(owner, { ...input, reason: "Cùng key khác nội dung" }),
      rejected(409),
    );
    await assert.rejects(
      buyer.open(owner, { ...input, requestKey: randomUUID(), quantity: 3 }),
      rejected(409),
    );
    await assert.rejects(
      buyer.open(owner, { ...input, requestKey: randomUUID() }),
      rejected(409),
    );
    await assert.rejects(
      buyer.open(reviewer, { ...input, requestKey: randomUUID() }),
      rejected(404),
    );
    const one = await buyer.case(owner, opened.id);
    assert.equal(one.events.length, 1);
    assert.equal(one.refunds.length, 0);
    assert.ok(one.events[0].fileName?.endsWith(".webp"));
    assert.equal(
      (await buyer.evidence(owner, one.events[0].id)).subarray(0, 4).toString(),
      "RIFF",
    );
    await assert.rejects(buyer.case(reviewer, opened.id), rejected(404));
    await assert.rejects(
      buyer.evidence(reviewer, one.events[0].id),
      rejected(404),
    );
    assert.equal(
      (await buyer.cases(owner, false, { status: "opened" })).items.filter(
        (c) => c.id === opened.id,
      ).length,
      1,
    );
    assert.equal(
      (await buyer.cases(reviewer, true, { shopId: sku.shop_id })).items.length,
      0,
    );
    step = "supplement retry and self handling denial";
    const action = {
      requestKey: randomUUID(),
      action: "supplement",
      message: "Bổ sung trong rollback",
    };
    await buyer.action(owner, opened.id, action);
    await buyer.action(owner, opened.id, action);
    await assert.rejects(
      buyer.action(owner, opened.id, { ...action, message: "Nội dung khác" }),
      rejected(409),
    );
    await assert.rejects(
      buyer.action(owner, opened.id, {
        requestKey: randomUUID(),
        action: "appeal",
        message: "Chưa có quyết định",
      }),
      rejected(409),
    );
    await assert.rejects(
      buyer.manage(owner, opened.id, {
        requestKey: randomUUID(),
        expectedStatus: "reviewing",
        action: "approved",
        message: "Không tự duyệt",
      }),
      rejected(403),
    );
    const after = await buyer.case(owner, opened.id);
    assert.equal(after.events.length, 2);
    assert.equal(after.status, "reviewing");
    assert.equal((await buyer.detail(owner, order.id)).lines[0].remaining, 1);
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM enab.refund WHERE order_id=$1",
          [order.id],
        )
      ).rows[0].n,
      0,
    );
    assert.equal(
      (
        await db.query(
          "SELECT has_table_privilege(current_user,'enab.refund','INSERT') AS yes",
        )
      ).rows[0].yes,
      false,
    );
    await db.query("ROLLBACK");
    assert.equal(
      (
        await db.query(
          "SELECT count(*)::int AS n FROM enab.sales_order WHERE id=$1",
          [order.id],
        )
      ).rows[0].n,
      0,
    );
    assert.deepEqual(
      (
        await db.query(
          "SELECT stock,held,price,code FROM enab.sku WHERE id=$1",
          [sku.id],
        )
      ).rows[0],
      before,
    );
    step = "two connection row lock";
    const second = await pool.connect();
    try {
      await db.query("BEGIN");
      await second.query("BEGIN");
      await second.query("SET LOCAL lock_timeout='1s'");
      await second.query("SET LOCAL statement_timeout='5s'");
      const old = (
        await db.query(
          "SELECT o.id,i.id AS item FROM enab.sales_order o JOIN enab.order_item i ON i.order_id=o.id WHERE o.buyer_id=$1 ORDER BY o.created_at LIMIT 1 FOR UPDATE OF o",
          [owner],
        )
      ).rows[0];
      assert.ok(old);
      await second.query("SELECT set_config('enab.actor_id',$1,true)", [owner]);
      await assert.rejects(
        second.query("SELECT enab.buyer_submit_review($1,0,5,'lock fixture')", [
          old.item,
        ]),
        (e: unknown) => (e as any).code === "55P03",
      );
    } finally {
      await second.query("ROLLBACK");
      second.release();
      await db.query("ROLLBACK");
    }
    console.log(
      JSON.stringify({
        passed: true,
        scope:
          "Hosted runtime enab_app buyer service, real independent delivery, cases/evidence, IDOR, retries, review versions, cancellation, two connection lock",
        fixturesRolledBack: true,
        persistentOrders: 0,
        persistentPayments: 0,
      }),
    );
  } finally {
    if (c) {
      await c.query("ROLLBACK").catch(() => undefined);
      c.release();
    }
    await pool.end();
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({
      message: "Buyer cloud rollback failed",
      step,
      status: e instanceof HttpException ? e.getStatus() : undefined,
      code: (e as any).code,
      assertion: e instanceof assert.AssertionError ? e.message : undefined,
    }),
  );
  process.exitCode = 1;
});
