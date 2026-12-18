import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import { InboxService, notice } from "../src/inbox";
import { conversationInput, messageInput, readInput } from "@enab/shared/inbox";
import { notificationSchema } from "@enab/shared/account";

const actor = "00000000-0000-4000-8000-000000000001";
const roomId = "00000000-0000-4000-8000-000000000002";
const shop = "00000000-0000-4000-8000-000000000003";
const key = "00000000-0000-4000-8000-000000000004";
const thread = {
  id: roomId,
  shopId: shop,
  buyer_id: actor,
  name: "Shop",
  side: "buyer",
  skuId: null,
  orderId: null,
  productName: null,
  lastBody: null,
  lastAt: null,
  unread: 0,
};
const saved = {
  id: key,
  conversation_id: roomId,
  sender_id: actor,
  body: "Xin chào",
  sentAt: new Date().toISOString(),
  sequence: "1",
};
type Call = { sql: string; args: unknown[] };
function fixture(
  options: {
    denied?: boolean;
    existing?: typeof saved;
    notificationFails?: boolean;
    rate?: number;
    schemaMissing?: boolean;
  } = {},
) {
  const calls: Call[] = [];
  let released = false;
  const client = {
    async query(sql: string, args: unknown[] = []) {
      calls.push({ sql, args });
      if (options.schemaMissing && sql.includes("SELECT c.id,c.shop_id"))
        throw Object.assign(Error("private schema detail"), { code: "42703" });
      let rows: unknown[] = [];
      if (sql.includes("FROM enab.account WHERE id=$1")) rows = [{ id: actor }];
      else if (sql.startsWith("SELECT c.id,c.shop_id"))
        rows = options.denied ? [] : [thread];
      else if (sql.includes("WHERE sender_id=$1 AND client_key=$2"))
        rows = options.existing ? [options.existing] : [];
      else if (sql.includes("count(*)::int AS n FROM enab.message"))
        rows = [{ n: options.rate ?? 0 }];
      else if (sql.includes("RETURNING next_sequence"))
        rows = [{ next_sequence: "1" }];
      else if (sql.startsWith("INSERT INTO enab.message")) rows = [saved];
      else if (
        sql.startsWith("INSERT INTO enab.notification") &&
        options.notificationFails
      )
        throw Error("notification write failed");
      return { rows, rowCount: rows.length };
    },
    release() {
      released = true;
    },
  };
  const pool = { connect: async () => client } as unknown as Pool;
  return { service: new InboxService(pool), calls, released: () => released };
}
const status = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;

test("message validation rejects forged identity, invalid context, blank/oversized body and read cursors", () => {
  assert.equal(
    messageInput.safeParse({ clientKey: key, body: "x", senderId: actor })
      .success,
    false,
  );
  assert.equal(
    conversationInput.safeParse({ shopId: shop, buyerId: actor }).success,
    false,
  );
  for (const body of ["   ", "x".repeat(1201)])
    assert.equal(
      messageInput.safeParse({ clientKey: key, body }).success,
      false,
    );
  for (const throughSequence of [-1, 1.5, Number.MAX_SAFE_INTEGER + 1])
    assert.equal(readInput.safeParse({ throughSequence }).success, false);
  assert.equal(
    messageInput.parse({ clientKey: key, body: " Xin chào " }).body,
    "Xin chào",
  );
});
test("an inaccessible conversation cannot be read, acknowledged or sent to", async () => {
  for (const action of ["history", "read", "send"] as const) {
    const f = fixture({ denied: true });
    await assert.rejects(
      action === "history"
        ? f.service.history(actor, roomId, {})
        : action === "read"
          ? f.service.read(actor, roomId, { throughSequence: 1 })
          : f.service.send(actor, roomId, { clientKey: key, body: "Xin chào" }),
      status(404),
    );
    assert.equal(
      f.calls.some((c) => /^(INSERT|UPDATE)\b/.test(c.sql)),
      false,
    );
    assert.equal(f.calls.at(-1)?.sql, "ROLLBACK");
    assert.equal(f.released(), true);
  }
});
test("retry of the same send returns the committed message without another notification", async () => {
  const f = fixture({ existing: saved });
  const result = await f.service.send(actor, roomId, {
    clientKey: key,
    body: "Xin chào",
  });
  assert.equal(result.id, key);
  assert.equal(result.mine, true);
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
  assert.equal(f.calls.at(-1)?.sql, "COMMIT");
});
test("an idempotency key cannot be repurposed for different content or another conversation", async () => {
  for (const existing of [
    { ...saved, body: "Khác" },
    { ...saved, conversation_id: shop },
  ]) {
    const f = fixture({ existing });
    await assert.rejects(
      f.service.send(actor, roomId, { clientKey: key, body: "Xin chào" }),
      status(409),
    );
    assert.equal(
      f.calls.some((c) => c.sql.startsWith("INSERT")),
      false,
    );
  }
});
test("message and notifications are one transaction; notification failure rolls back send", async () => {
  const f = fixture({ notificationFails: true });
  await assert.rejects(
    f.service.send(actor, roomId, { clientKey: key, body: "Xin chào" }),
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT INTO enab.message")),
    true,
  );
  assert.equal(
    f.calls.some((c) => c.sql === "COMMIT"),
    false,
  );
  assert.equal(f.calls.at(-1)?.sql, "ROLLBACK");
  assert.equal(f.released(), true);
});
test("per-account send rate limit is enforced before any insert", async () => {
  const f = fixture({ rate: 30 });
  await assert.rejects(
    f.service.send(actor, roomId, { clientKey: key, body: "Xin chào" }),
    status(429),
  );
  assert.equal(
    f.calls.some((c) => c.sql.startsWith("INSERT")),
    false,
  );
});
test("missing messaging migration fails with safe retryable 503", async () => {
  const f = fixture({ schemaMissing: true });
  await assert.rejects(f.service.history(actor, roomId, {}), status(503));
});
test("plain legacy notification text stays readable; arbitrary links are never accepted", () => {
  const row = {
    id: key,
    body: "Cập nhật tài khoản",
    createdAt: new Date().toISOString(),
    readAt: null,
  };
  assert.equal(notice(row).body, row.body);
  assert.equal(
    notice({
      ...row,
      body: JSON.stringify({
        kind: "message",
        conversationId: "https://evil.invalid",
      }),
    }).conversationId,
    null,
  );
  assert.equal(
    notice({
      ...row,
      body: JSON.stringify({ kind: "message", conversationId: roomId }),
    }).conversationId,
    roomId,
  );
});
test("notification preferences retain the old four pairs and support in-app message opt-out", () => {
  const preferences = ["orders", "marketing"].flatMap((topic) =>
    ["in_app", "email"].map((channel) => ({ topic, channel, enabled: false })),
  );
  assert.equal(
    notificationSchema.safeParse({ preferences, contentId: key }).success,
    true,
  );
  assert.equal(
    notificationSchema.safeParse({
      preferences: [
        ...preferences,
        { topic: "messages", channel: "in_app", enabled: false },
      ],
      contentId: key,
    }).success,
    true,
  );
  assert.equal(
    notificationSchema.safeParse({
      preferences: [
        ...preferences,
        { topic: "messages", channel: "email", enabled: true },
      ],
      contentId: key,
    }).success,
    false,
  );
});
