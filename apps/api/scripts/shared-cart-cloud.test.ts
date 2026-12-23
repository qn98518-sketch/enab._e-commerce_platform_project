// Existing verified QA accounts only. Every fixture/order/notice is in one outer ROLLBACK.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { HttpException } from "@nestjs/common";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { SharedCartService } from "../src/shared-cart";
import { CommerceService } from "../src/commerce";
let stage = "connect";
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
async function main() {
  const pool = createPool(),
    c = await pool.connect();
  let fixtureCart: string | undefined, secondCart: string | undefined;
  try {
    await c.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await c.query("SET LOCAL statement_timeout='20s'");
    const accounts = (
      await c.query<{ id: string; email: string }>(
        "SELECT id,email FROM enab.account WHERE status='active' AND email_verified_at IS NOT NULL AND lower(email) IN ('qn98518@gmail.com','quannmth03121@fpt.edu.vn') ORDER BY email",
      )
    ).rows;
    const owner = accounts.find(
        (a) => a.email.toLowerCase() === "qn98518@gmail.com",
      ),
      helper = accounts.find(
        (a) => a.email.toLowerCase() === "quannmth03121@fpt.edu.vn",
      );
    assert.ok(
      owner && helper,
      "Existing selected verified QA accounts required; never create/grant users",
    );
    const third = (
      await c.query<{ id: string }>(
        "SELECT id FROM enab.account WHERE status='active' AND id<>ALL($1::uuid[]) LIMIT 1",
        [[owner.id, helper.id]],
      )
    ).rows[0]?.id;
    assert.ok(
      third,
      "A third existing active account required for access denial",
    );
    const sku = (
      await c.query<{ id: string; stock: number; held: number }>(
        "SELECT k.id,k.stock,k.held FROM enab.sku k JOIN enab.catalog c ON c.id=k.id WHERE c.available>=4 ORDER BY k.id LIMIT 1",
      )
    ).rows[0];
    assert.ok(sku, "Existing available SKU required");
    const personal = async () =>
      JSON.stringify(
        (
          await c.query(
            "SELECT c.id,c.owner_id,c.revision,ci.sku_id,ci.quantity,ci.selected FROM enab.cart c LEFT JOIN enab.cart_item ci ON ci.cart_id=c.id WHERE c.kind='personal' AND c.owner_id=ANY($1::uuid[]) ORDER BY c.id,ci.sku_id",
            [[owner.id, helper.id]],
          )
        ).rows,
      );
    const personalBefore = await personal();
    const client = {
      async query(sql: string, args?: unknown[]) {
        if (sql.startsWith("BEGIN")) return c.query("SAVEPOINT shared_request");
        if (sql === "COMMIT")
          return c.query("RELEASE SAVEPOINT shared_request");
        if (sql === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT shared_request");
          return c.query("RELEASE SAVEPOINT shared_request");
        }
        try {
          return await c.query(sql, args);
        } catch (e) {
          const err = e as { code?: string; message?: string };
          console.error(
            JSON.stringify({
              stage,
              sqlOperation: sql.split(/\s+/)[0],
              code: err.code,
              permission: err.message?.match(
                /permission denied for (?:table|sequence|function) [\w.]+/,
              )?.[0],
            }),
          );
          throw e;
        }
      },
      release() {},
    };
    const runtime = { connect: async () => client } as unknown as Pool,
      shared = new SharedCartService(runtime),
      commerce = new CommerceService(runtime);
    const dbDenied = async (sql: string, args: unknown[]) => {
      await c.query("SAVEPOINT expected_denial");
      try {
        await assert.rejects(c.query(sql, args), (e) =>
          ["P0001", "23514", "42501"].includes((e as { code: string }).code),
        );
      } finally {
        await c.query("ROLLBACK TO SAVEPOINT expected_denial");
        await c.query("RELEASE SAVEPOINT expected_denial");
      }
    };
    stage = "invite idempotency and visibility";
    const requestKey = randomUUID();
    let share = await shared.create(owner.id, {
      email: helper.email,
      requestKey,
    });
    fixtureCart = share.cartId;
    const retry = await shared.create(owner.id, {
      email: helper.email,
      requestKey,
    });
    assert.equal(retry.id, share.id);
    assert.equal(retry.invitedAt, share.invitedAt);
    assert.equal(retry.expiresAt, share.expiresAt);
    assert.equal(
      Date.parse(share.inviteUntil) - Date.parse(share.invitedAt),
      86400000,
    );
    assert.equal(
      Date.parse(share.expiresAt) - Date.parse(share.invitedAt),
      30 * 86400000,
    );
    await assert.rejects(shared.get(third, share.id), denied(404));
    await assert.rejects(
      shared.action(third, share.id, "accept", {}),
      denied(404),
    );
    await assert.rejects(
      shared.action(owner.id, share.id, "accept", {}),
      denied(403),
    );
    assert.deepEqual((await shared.get(helper.id, share.id)).lines, []);
    share = await shared.action(helper.id, share.id, "accept", {});
    assert.equal(share.status, "active");
    assert.equal(
      (await shared.action(helper.id, share.id, "accept", {})).id,
      share.id,
    );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner.id]);
    await dbDenied(
      "UPDATE enab.cart_invite SET expires_at=expires_at+interval '1 day' WHERE id=$1",
      [share.id],
    );
    stage = "separate cart, quantities and frozen handoff";
    share = await shared.mutate(
      helper.id,
      share.id,
      null,
      { revision: share.revision, skuId: sku.id, quantity: 1 },
      "add",
    );
    const once = share.revision;
    await assert.rejects(
      shared.mutate(
        helper.id,
        share.id,
        null,
        { revision: once - 1, skuId: sku.id, quantity: 1 },
        "add",
      ),
      denied(409),
    );
    share = await shared.mutate(
      helper.id,
      share.id,
      sku.id,
      { revision: share.revision, quantity: 2 },
      "change",
    );
    assert.equal(share.lines[0].quantity, 2);
    share = await shared.mutate(
      helper.id,
      share.id,
      sku.id,
      { revision: share.revision },
      "remove",
    );
    await assert.rejects(
      shared.action(helper.id, share.id, "handoff", {
        revision: share.revision,
      }),
      denied(409),
    );
    share = await shared.mutate(
      helper.id,
      share.id,
      null,
      { revision: share.revision, skuId: sku.id, quantity: 1 },
      "add",
    );
    share = await shared.action(helper.id, share.id, "handoff", {
      revision: share.revision,
    });
    assert.equal(share.status, "review");
    await shared.action(helper.id, share.id, "handoff", {
      revision: share.revision,
    });
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [owner.id]);
    assert.equal(
      Number(
        (
          await c.query(
            "SELECT count(*) n FROM enab.notification WHERE recipient_id=$1 AND event_key=$2",
            [owner.id, "shared:" + share.id + ":handoff:" + share.revision],
          )
        ).rows[0].n,
      ),
      1,
    );
    await assert.rejects(
      shared.mutate(
        helper.id,
        share.id,
        sku.id,
        { revision: share.revision, quantity: 2 },
        "change",
      ),
      denied(409),
    );
    await assert.rejects(
      shared.action(helper.id, share.id, "approve", {
        revision: share.revision,
      }),
      denied(403),
    );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [helper.id]);
    await dbDenied(
      "UPDATE enab.cart SET approved_revision=revision,approved_at=clock_timestamp(),approved_by=$2 WHERE id=$1",
      [share.cartId, owner.id],
    );
    const body = (revision: number) => ({
      source: "shared",
      sharedInviteId: share.id,
      sharedRevision: revision,
      recipient: {
        name: "ROLLBACK shared cart QA",
        phone: "0000000000",
        city: "Không giao hàng",
        ward: "Phường kiểm thử",
        address: "Fixture trong transaction luôn rollback",
      },
      delivery: "standard",
      method: "cod",
      code: "",
    });
    await assert.rejects(
      commerce.preview(helper.id, body(share.revision)),
      denied(403),
    );
    await assert.rejects(
      shared.action(owner.id, share.id, "approve", {
        revision: share.revision - 1,
      }),
      denied(409),
    );
    share = await shared.action(owner.id, share.id, "approve", {
      revision: share.revision,
    });
    const oldQuote = await commerce.preview(owner.id, body(share.revision));
    stage = "changed review invalidates old checkout";
    share = await shared.action(owner.id, share.id, "resume", {
      revision: share.revision,
    });
    assert.equal(share.approvedRevision, null);
    share = await shared.mutate(
      helper.id,
      share.id,
      sku.id,
      { revision: share.revision, quantity: 2 },
      "change",
    );
    await assert.rejects(
      commerce.place(owner.id, {
        quoteId: oldQuote.id,
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    share = await shared.action(helper.id, share.id, "handoff", {
      revision: share.revision,
    });
    share = await shared.action(owner.id, share.id, "approve", {
      revision: share.revision,
    });
    stage = "finish, lost-response retry and private results";
    const quote = await commerce.preview(owner.id, body(share.revision)),
      key = randomUUID();
    const placed = await commerce.place(owner.id, {
      quoteId: quote.id,
      requestKey: key,
    });
    assert.equal(placed.status, "placed");
    if (placed.status !== "placed") throw Error("Expected placed");
    assert.ok(placed.orders.length);
    assert.ok(
      placed.orders.every(
        (o) => o.method === "cod" && o.paymentStatus === "unpaid",
      ),
    );
    const repeated = await commerce.place(owner.id, {
      quoteId: quote.id,
      requestKey: key,
    });
    assert.equal(repeated.status, "placed");
    if (repeated.status !== "placed") throw Error("Expected idempotent placed");
    assert.deepEqual(
      repeated.orders.map((o) => o.id),
      placed.orders.map((o) => o.id),
    );
    assert.equal((await commerce.state(owner.id, quote.id)).status, "placed");
    await assert.rejects(commerce.state(helper.id, quote.id), denied(404));
    const done = await shared.get(owner.id, share.id);
    assert.equal(done.status, "completed");
    assert.equal(done.completion?.confirmedBy, owner.id);
    assert.equal(done.completion?.checkoutId, quote.id);
    const helperDone = await shared.get(helper.id, share.id);
    assert.deepEqual(helperDone.lines, []);
    assert.equal(helperDone.completion, null);
    await assert.rejects(
      shared.mutate(
        helper.id,
        share.id,
        sku.id,
        { revision: done.revision, quantity: 1 },
        "change",
      ),
      denied(409),
    );
    stage = "revoke while owner quote open";
    let revoked = await shared.create(owner.id, {
      email: helper.email,
      requestKey: randomUUID(),
    });
    secondCart = revoked.cartId;
    revoked = await shared.action(helper.id, revoked.id, "accept", {});
    revoked = await shared.mutate(
      helper.id,
      revoked.id,
      null,
      { revision: revoked.revision, skuId: sku.id, quantity: 1 },
      "add",
    );
    revoked = await shared.action(helper.id, revoked.id, "handoff", {
      revision: revoked.revision,
    });
    revoked = await shared.action(owner.id, revoked.id, "approve", {
      revision: revoked.revision,
    });
    const revokedQuote = await commerce.preview(owner.id, {
      ...body(revoked.revision),
      sharedInviteId: revoked.id,
    });
    await shared.action(owner.id, revoked.id, "revoke", {});
    assert.equal((await shared.get(helper.id, revoked.id)).status, "revoked");
    await assert.rejects(
      commerce.place(owner.id, {
        quoteId: revokedQuote.id,
        requestKey: randomUUID(),
      }),
      denied(409),
    );
    await assert.rejects(
      shared.mutate(
        helper.id,
        revoked.id,
        sku.id,
        { revision: revoked.revision, quantity: 2 },
        "change",
      ),
      denied(409),
    );
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [helper.id]);
    await dbDenied(
      "UPDATE enab.cart_item SET quantity=2 WHERE cart_id=$1 AND sku_id=$2",
      [revoked.cartId, sku.id],
    );
    assert.equal(
      await personal(),
      personalBefore,
      "Both personal carts must be unchanged",
    );
    await c.query("ROLLBACK");
    assert.equal(
      Number(
        (
          await c.query(
            "SELECT count(*) n FROM enab.cart WHERE id=ANY($1::uuid[])",
            [[fixtureCart, secondCart]],
          )
        ).rows[0].n,
      ),
      0,
    );
    const stock = (
      await c.query("SELECT stock,held FROM enab.sku WHERE id=$1", [sku.id])
    ).rows[0];
    assert.equal(stock.stock, sku.stock);
    assert.equal(stock.held, sku.held);
    console.log(
      JSON.stringify({
        kind: "supabase-runtime-rollback",
        passed: true,
        personalCartsUnchanged: true,
        fixturesRemaining: 0,
        ordersCommitted: 0,
        tests: [
          "invite retries",
          "verified recipient visibility",
          "accept once",
          "expiry immutable",
          "SKU changes",
          "handoff lock",
          "DB denies helper approval",
          "old quote invalidated",
          "owner checkout",
          "response-loss replay",
          "private results",
          "completion closes grant",
          "revocation blocks open quote",
        ],
      }),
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
      sharedCartRollbackTestFailed: true,
      stage,
      code: (e as { code?: string }).code,
      status: e instanceof HttpException ? e.getStatus() : undefined,
      assertion: e instanceof assert.AssertionError ? e.message : undefined,
    }),
  );
  process.exitCode = 1;
});
