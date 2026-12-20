import "reflect-metadata";
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Pool } from "pg";
import { OffersService } from "../src/offers";
import { publicOffersSchema } from "@enab/shared/offers";
const now = "2026-12-20T00:00:00.000Z";
const empty = { serverNow: now, vouchers: [], products: [] };

test("offers accepts only the explicit public contract", () => {
  assert.deepEqual(publicOffersSchema.parse(empty), empty);
  assert.equal(
    publicOffersSchema.safeParse({ ...empty, buyerId: "private" }).success,
    false,
  );
  const voucher = {
    code: "ENAB10",
    title: "10%",
    percentOff: 10,
    minSpend: 0,
    maxDiscount: 30000,
    startsAt: now,
    endsAt: now,
    perUserLimit: 1,
    scope: "platform",
    shopName: null,
    productIds: [],
  };
  assert.equal(
    publicOffersSchema.safeParse({
      ...empty,
      vouchers: [{ ...voucher, createdBy: "private" }],
    }).success,
    false,
  );
  assert.equal(
    publicOffersSchema.safeParse({
      ...empty,
      vouchers: [{ ...voucher, percentOff: 101 }],
    }).success,
    false,
  );
});

test("read model commits a read-only transaction, validates and releases the connection", async () => {
  const calls: string[] = [];
  const pool = {
    connect: async () => ({
      query: async (sql: string) => {
        calls.push(sql);
        return { rows: [empty] };
      },
      release: () => calls.push("RELEASE"),
    }),
  } as unknown as Pool;
  assert.deepEqual(await new OffersService(pool).list(), empty);
  assert.equal(calls[0], "BEGIN READ ONLY");
  assert.match(calls[1], /statement_timeout/);
  assert.deepEqual(calls.slice(-2), ["COMMIT", "RELEASE"]);
});

test("database and contract failures never disclose internals and always release", async () => {
  for (const contractFailure of [false, true]) {
    const calls: string[] = [];
    const pool = {
      connect: async () => ({
        query: async (sql: string) => {
          calls.push(sql);
          if (sql.startsWith("WITH")) {
            if (contractFailure)
              return {
                rows: [{ ...empty, products: [{ secret: "must not escape" }] }],
              };
            throw Error("password=private, internal SQL");
          }
          return { rows: [] };
        },
        release: () => calls.push("RELEASE"),
      }),
    } as unknown as Pool;
    await assert.rejects(
      new OffersService(pool).list(),
      (e: Error & { getStatus(): number }) => {
        assert.equal(e.getStatus(), 503);
        assert.doesNotMatch(e.message, /password|SQL|secret/);
          assert.match(e.message, /Chưa thể tải ưu đãi/);
        return true;
      },
    );
    assert.deepEqual(calls.slice(-2), ["ROLLBACK", "RELEASE"]);
  }
});
test("connection failures also use a generic 503", async () => {
  const pool = {
    connect: async () => {
      throw Error("internal host");
    },
  } as unknown as Pool;
  await assert.rejects(
    new OffersService(pool).list(),
    (e: Error & { getStatus(): number }) =>
      e.getStatus() === 503 && !e.message.includes("host"),
  );
});
