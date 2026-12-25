// Explicit integration test against configured Supabase. All fixtures, messages,
// read receipts and notifications remain in ONE outer transaction and roll back.
// Does not create Auth accounts, send email, or commit messages to real users.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import { createPool } from "../src/database";
import { InboxService } from "../src/inbox";
import { HttpException } from "@nestjs/common";

async function main() {
  const pool = createPool(),
    c = await pool.connect();
  try {
    await c.query("BEGIN");
    await c.query("SET LOCAL statement_timeout='20s'");
    const fixture = (
      await c.query(`SELECT s.id AS shop,s.owner_id AS seller,a.id AS buyer
      FROM enab.shop s CROSS JOIN LATERAL (SELECT id FROM enab.account a
      WHERE a.status='active' AND a.id<>s.owner_id AND NOT enab.has_permission(a.id,'inbox.reply',s.id)
      ORDER BY id LIMIT 1) a WHERE s.status='active' ORDER BY s.id LIMIT 1`)
    ).rows[0];
    assert.ok(
      fixture,
      "Need one active shop and an existing independent active buyer; no account will be created.",
    );
    const client = {
      async query(text: string, values?: unknown[]) {
        if (text === "BEGIN") return c.query("SAVEPOINT inbox_request");
        if (text === "COMMIT")
          return c.query("RELEASE SAVEPOINT inbox_request");
        if (text === "ROLLBACK") {
          await c.query("ROLLBACK TO SAVEPOINT inbox_request");
          return c.query("RELEASE SAVEPOINT inbox_request");
        }
        return c.query(text, values);
      },
      release() {
        /* The outer test owns the one connection. */
      },
    };
    const service = new InboxService({
      connect: async () => client,
    } as unknown as Pool);
    await assert.rejects(
      service.open(fixture.seller, { shopId: fixture.shop }),
      (e: unknown) =>
        e instanceof HttpException &&
        e.getStatus() === 403 &&
        (e.getResponse() as { code?: string }).code === "INBOX_OWN_SHOP",
    );
    await assert.rejects(
      service.open(fixture.buyer, { shopId: randomUUID() }),
      (e: unknown) =>
        e instanceof HttpException &&
        e.getStatus() === 404 &&
        (e.getResponse() as { code?: string }).code ===
          "INBOX_SHOP_UNAVAILABLE",
    );
    await c.query(
      "INSERT INTO enab.notification_preference(user_id,topic,channel,enabled) SELECT x,'messages','in_app',true FROM unnest($1::uuid[]) x ON CONFLICT(user_id,topic,channel) DO UPDATE SET enabled=true",
      [[fixture.buyer, fixture.seller]],
    );
    const room = (
      await c.query(
        "INSERT INTO enab.conversation(buyer_id,shop_id) VALUES($1,$2) RETURNING id",
        [fixture.buyer, fixture.shop],
      )
    ).rows[0].id;
    const first = {
      clientKey: randomUUID(),
      body: "Kiểm thử giao dịch — không lưu sau rollback",
    };
    const sent = await service.send(fixture.buyer, room, first);
    const opened = await service.open(fixture.buyer, { shopId: fixture.shop });
    assert.equal(
      (await service.open(fixture.buyer, { shopId: fixture.shop })).id,
      opened.id,
    );
    assert.ok(
      (await service.list(fixture.buyer, {})).items.some(
        (item) => item.id === room,
      ),
    );
    assert.ok(
      (await service.list(fixture.seller, {})).items.some(
        (item) => item.id === room,
      ),
    );
    const sellerNotices = await service.notices(fixture.seller, {});
    const ownNotice = sellerNotices.items.find(
      (item) => item.conversationId === room,
    );
    assert.ok(ownNotice);
    await service.readNotice(fixture.seller, ownNotice.id);
    assert.ok(
      (await service.notices(fixture.seller, {})).items.find(
        (item) => item.id === ownNotice.id,
      )?.readAt,
    );
    await service.readNotices(fixture.seller, {
      through: new Date(sellerNotices.through).toISOString(),
    });
    const again = await service.send(fixture.buyer, room, first);
    assert.equal(again.id, sent.id);
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.message WHERE conversation_id=$1",
          [room],
        )
      ).rows[0].n,
      1,
    );
    await assert.rejects(
      service.send(fixture.buyer, room, { ...first, body: "Nội dung khác" }),
      (e: unknown) => e instanceof HttpException && e.getStatus() === 409,
    );
    const history = await service.history(fixture.seller, room, {});
    assert.equal(history.items.length, 1);
    assert.equal(history.items[0].mine, false);
    assert.equal(history.conversation.side, "shop");
    assert.equal(history.conversation.unread, 1);
    assert.equal(
      (await service.history(fixture.seller, room, { before: sent.sequence }))
        .items.length,
      0,
    );
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.notification WHERE recipient_id=$1 AND event_key=$2",
          [fixture.seller, "message:" + sent.id],
        )
      ).rows[0].n,
      1,
    );
    await service.read(fixture.seller, room, {
      throughSequence: sent.sequence,
    });
    assert.equal(
      (await service.history(fixture.seller, room, {})).conversation.unread,
      0,
    );
    const reply = await service.send(fixture.seller, room, {
      clientKey: randomUUID(),
      body: "Phản hồi kiểm thử — rollback",
    });
    assert.equal(
      (await service.history(fixture.buyer, room, {})).conversation.unread,
      1,
    );
    const third = (
      await c.query(
        "SELECT id FROM enab.account WHERE status='active' AND id<>$1 AND id<>$2 AND NOT enab.has_permission(id,'inbox.reply',$3) LIMIT 1",
        [fixture.buyer, fixture.seller, fixture.shop],
      )
    ).rows[0];
    if (third) {
      await assert.rejects(
        service.history(third.id, room, {}),
        (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
      );
      await assert.rejects(
        service.send(third.id, room, {
          clientKey: randomUUID(),
          body: "Không được phép",
        }),
        (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
      );
      const notification = (
        await c.query(
          "SELECT id FROM enab.notification WHERE recipient_id=$1 AND event_key=$2",
          [fixture.buyer, "message:" + reply.id],
        )
      ).rows[0];
      if (notification)
        await assert.rejects(
          service.readNotice(third.id, notification.id),
          (e: unknown) => e instanceof HttpException && e.getStatus() === 404,
        );
    }
    await c.query(
      "INSERT INTO enab.notification_preference(user_id,topic,channel,enabled) VALUES($1,'messages','in_app',false) ON CONFLICT(user_id,topic,channel) DO UPDATE SET enabled=false",
      [fixture.buyer],
    );
    const muted = await service.send(fixture.seller, room, {
      clientKey: randomUUID(),
      body: "Kiểm thử tùy chọn — rollback",
    });
    assert.equal(
      (
        await c.query(
          "SELECT count(*)::int AS n FROM enab.notification WHERE recipient_id=$1 AND event_key=$2",
          [fixture.buyer, "message:" + muted.id],
        )
      ).rows[0].n,
      0,
    );
    // Out-of-range read cursor is clamped; future messages remain unread.
    await service.read(fixture.buyer, room, {
      throughSequence: Number.MAX_SAFE_INTEGER,
    });
    await service.send(fixture.seller, room, {
      clientKey: randomUUID(),
      body: "Tin đến sau mốc đọc — rollback",
    });
    assert.equal(
      (await service.history(fixture.buyer, room, {})).conversation.unread,
      1,
    );
    console.log(
      JSON.stringify({
        cloudIntegration: "passed",
        openAndList: true,
        ownShopAndUnavailableRejection: true,
        notificationListAndRead: true,
        historyCursor: true,
        idempotency: true,
        ownerReply: true,
        readReceipts: true,
        notificationOptOut: true,
        futureMessageUnread: true,
        crossAccount: third ? "passed" : "not_tested_no_third_account",
        writes: "rolled_back_in_finally",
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
    "Inbox cloud integration failed:",
    e instanceof assert.AssertionError
      ? e.message
      : "Check migration, permissions and Supabase connectivity. No raw driver errors or private data printed.",
  );
  process.exitCode = 1;
});
