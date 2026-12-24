import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import { BuyerService } from "../src/buyer";
import { CommerceService } from "../src/commerce";
import {
  buyerReturn,
  buyerPage,
  buyerReview,
  buyerCaseAction,
} from "@enab/shared/buyer";
const a = "00000000-0000-4000-8000-000000000001",
  id = "00000000-0000-4000-8000-000000000002";
const valid = {
  requestKey: a,
  itemId: id,
  quantity: 1,
  reason: "Hàng bị lỗi",
  detail: "",
  resolution: "return",
};
const status = (s: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === s;
test("strict input rejects actor/order injection, invalid quantities, files, dates, stars and revisions", () => {
  assert.equal(buyerReturn.safeParse(valid).success, true);
  for (const x of [
    { ...valid, buyerId: a },
    { ...valid, orderId: a },
    { ...valid, quantity: 0 },
    { ...valid, quantity: 1.5 },
    { ...valid, quantity: 1000 },
    { ...valid, reason: "x" },
    { ...valid, file: { name: "x.html", mime: "text/html", data: "xxxx" } },
  ])
    assert.equal(buyerReturn.safeParse(x).success, false);
  for (const x of [
    { stars: 0, version: 0, body: "" },
    { stars: 6, version: 0, body: "" },
    { stars: 3.1, version: 0, body: "" },
    { stars: 4, version: -1, body: "" },
    { stars: 5, version: 0, body: "", buyerId: a },
  ])
    assert.equal(buyerReview.safeParse(x).success, false);
  assert.equal(
    buyerPage.safeParse({ status: "all", offset: -1 }).success,
    false,
  );
  assert.equal(buyerPage.safeParse({ status: "injected" }).success, false);
  assert.equal(
    buyerCaseAction.safeParse({
      requestKey: a,
      action: "approved",
      message: "Không cho buyer tự duyệt",
    }).success,
    false,
  );
});
test("invalid request cannot reach database", async () => {
  let connected = false;
  const s = new BuyerService({
    connect: async () => {
      connected = true;
      throw Error();
    },
  } as unknown as Pool);
  assert.throws(() => s.open(a, { ...valid, buyerId: a }), status(400));
  assert.equal(connected, false);
});
test("order detail for another buyer is not found and is rolled back/released", async () => {
  const calls: { sql: string; args?: unknown[] }[] = [];
  let released = false;
  const pool = {
    connect: async () => ({
      query: async (sql: string, args?: unknown[]) => {
        calls.push({ sql, args });
        if (sql.startsWith("SELECT 1 FROM enab.account"))
          return { rowCount: 1, rows: [{}] };
        return { rowCount: 0, rows: [] };
      },
      release: () => {
        released = true;
      },
    }),
  } as unknown as Pool;
  await assert.rejects(new BuyerService(pool).detail(a, id), status(404));
  const query = calls.find((c) => c.sql.includes("enab.buyer_delivered(id)"));
  assert.ok(query?.sql.includes("buyer_id=$2"));
  assert.deepEqual(query?.args, [id, a]);
  assert.equal(calls.at(-1)?.sql, "ROLLBACK");
  assert.equal(released, true);
  assert.equal(
    calls.some((c) => c.sql.includes("SELECT * FROM enab.order_item")),
    false,
  );
});
test("case lookup denies foreign id before reading history or refunds", async () => {
  let privateRead = false;
  const pool = {
    connect: async () => ({
      query: async (sql: string, args?: unknown[]) => {
        if (
          sql.includes("FROM enab.after_sale_event") ||
          sql.includes("FROM enab.refund")
        )
          privateRead = true;
        if (sql.startsWith("SELECT 1 FROM enab.account"))
          return { rowCount: 1, rows: [{}] };
        if (sql.includes("FROM enab.return_case WHERE id")) {
          assert.deepEqual(args, [id, a]);
          assert.ok(sql.includes("buyer_id=$2"));
        }
        return { rowCount: 0, rows: [] };
      },
      release: () => {},
    }),
  } as unknown as Pool;
  await assert.rejects(new BuyerService(pool).case(a, id), status(404));
  assert.equal(privateRead, false);
});
test("evidence read binds buyer and shop permissions, hides foreign proof", async () => {
  let checked = false;
  const pool = {
    connect: async () => ({
      query: async (sql: string, args?: unknown[]) => {
        if (sql.startsWith("SELECT 1 FROM enab.account"))
          return { rowCount: 1, rows: [{}] };
        if (sql.includes("SELECT e.body")) {
          checked = true;
          assert.deepEqual(args, [id, a]);
          assert.ok(sql.includes("r.buyer_id=$2"));
          assert.ok(sql.includes("'return.respond'"));
        }
        return { rowCount: 0, rows: [] };
      },
      release: () => {},
    }),
  } as unknown as Pool;
  await assert.rejects(new BuyerService(pool).evidence(a, id), status(404));
  assert.equal(checked, true);
});
test("image payload is decoded/verified before any DB write", async () => {
  let connected = false;
  const s = new BuyerService({
    connect: async () => {
      connected = true;
      throw Error();
    },
  } as unknown as Pool);
  await assert.rejects(
    s.open(a, {
      ...valid,
      file: {
        name: "fake.png",
        mime: "image/png",
        data: Buffer.from("<script>alert(1)</script>").toString("base64"),
      },
    }),
    status(400),
  );
  assert.equal(connected, false);
});
test("handover race returns current status without cancellation update", async () => {
  let wrote = false;
  const pool = {
    connect: async () => ({
      query: async (sql: string, args?: unknown[]) => {
        if (sql.startsWith("SELECT id FROM enab.account"))
          return { rowCount: 1, rows: [{ id: a }] };
        if (sql.startsWith("SELECT status")) {
          assert.deepEqual(args, [id, a]);
          return {
            rowCount: 1,
            rows: [
              { status: "shipping", checkout_quote_id: null, voucher_id: null },
            ],
          };
        }
        if (sql.startsWith("UPDATE")) wrote = true;
        return { rowCount: 0, rows: [] };
      },
      release: () => {},
    }),
  } as unknown as Pool;
  await assert.rejects(
    new CommerceService(pool).cancel(a, id, { reason: "Chưa cần sản phẩm" }),
    (e: unknown) => {
      assert.ok(e instanceof HttpException);
      assert.equal(e.getStatus(), 409);
      assert.equal(
        (e.getResponse() as { currentStatus: string }).currentStatus,
        "shipping",
      );
      return true;
    },
  );
  assert.equal(wrote, false);
});
test("database faults are generic and connection is released", async () => {
  let released = false;
  const pool = {
    connect: async () => ({
      query: async (sql: string) => {
        if (sql === "ROLLBACK") return { rows: [] };
        throw Object.assign(Error("private host and database details"), {
          code: "42501",
        });
      },
      release: () => {
        released = true;
      },
    }),
  } as unknown as Pool;
  await assert.rejects(new BuyerService(pool).reviews(a), (e: unknown) => {
    assert.ok(e instanceof HttpException);
    assert.equal(e.getStatus(), 403);
    assert.ok(!e.message.includes("host"));
    return true;
  });
  assert.equal(released, true);
});
test("control characters and NUL bytes are rejected in buyer inputs", () => {
  for (const x of [
    { ...valid, reason: "Hàng bị\u0000lỗi" },
    { ...valid, detail: "Chi tiết\u0007ẩn" },
    {
      ...valid,
      file: { name: "bad\u0000name.png", mime: "image/png", data: "AAAA" },
    },
  ])
    assert.equal(buyerReturn.safeParse(x).success, false);
  assert.equal(
    buyerReview.safeParse({ stars: 5, version: 0, body: "Tốt\u0000" }).success,
    false,
  );
  assert.equal(
    buyerCaseAction.safeParse({
      requestKey: a,
      action: "appeal",
      message: "Khiếu nại\u0000",
    }).success,
    false,
  );
});
test("buyer cannot appeal an already approved or closed return case and seller cannot reopen closed cases", async () => {
  for (const caseStatus of ["approved", "received", "closed"]) {
    let calledRpc = false;
    const pool = {
      connect: async () => ({
        query: async (sql: string) => {
          if (sql.startsWith("SELECT 1 FROM enab.account"))
            return { rowCount: 1, rows: [{}] };
          if (sql.includes("FROM enab.return_case WHERE id=$1 AND buyer_id=$2"))
            return { rowCount: 1, rows: [{ status: caseStatus }] };
          if (sql.includes("buyer_case_command")) calledRpc = true;
          return { rowCount: 0, rows: [] };
        },
        release: () => {},
      }),
    } as unknown as Pool;
    await assert.rejects(
      new BuyerService(pool).action(a, id, {
        requestKey: a,
        action: "appeal",
        message: "Khiếu nại trạng thái không hợp lệ",
      }),
      status(409),
    );
    assert.equal(calledRpc, false);
  }
  let calledRpc = false;
  const closedPool = {
    connect: async () => ({
      query: async (sql: string) => {
        if (sql.startsWith("SELECT 1 FROM enab.account"))
          return { rowCount: 1, rows: [{}] };
        if (sql.includes("SELECT r.status,r.item_id"))
          return {
            rowCount: 1,
            rows: [
              {
                status: "closed",
                item_id: id,
                quantity: 1,
                appeal_status: "open",
                item_qty: 2,
              },
            ],
          };
        if (sql.includes("buyer_case_command")) calledRpc = true;
        return { rowCount: 0, rows: [] };
      },
      release: () => {},
    }),
  } as unknown as Pool;
  await assert.rejects(
    new BuyerService(closedPool).manage(a, id, {
      requestKey: a,
      expectedStatus: "closed",
      action: "rejected",
      message: "Không được mở lại hồ sơ đã đóng",
    }),
    status(409),
  );
  assert.equal(calledRpc, false);
});
