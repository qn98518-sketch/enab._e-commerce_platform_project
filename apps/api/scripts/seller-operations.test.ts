import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import {
  operations,
  reports,
  submitOperation,
} from "../src/seller-tools/operations";
import type { WorkspaceContext } from "../src/workspace/context";
const actor = "00000000-0000-4000-8000-000000000001",
  shopId = "00000000-0000-4000-8000-000000000002",
  skuId = "00000000-0000-4000-8000-000000000003",
  requestKey = "00000000-0000-4000-8000-000000000004";
function mock() {
  const calls: { sql: string; args: unknown[] }[] = [],
    rights: string[] = [];
  const client = {
    query: async (sql: string, args: unknown[]) => {
      calls.push({ sql, args });
      return {
        rows: /^\s*(insert into enab.b2b_(offer|quote)|update enab.b2b_order)/i.test(
          sql,
        )
          ? [{ id: skuId }]
          : [],
      };
    },
  };
  const ctx = {
    tx: (id: string, fn: (client: unknown) => unknown) => {
      assert.equal(id, actor);
      return fn(client);
    },
    shop: async (c: unknown, id: string, store: string, p: string) => {
      assert.equal(store, shopId);
      assert.equal(id, actor);
      rights.push(p);
      return { id: store };
    },
    require: async (c: unknown, id: string, p: string, store: string) => {
      assert.equal(store, shopId);
      rights.push(p);
    },
    audit: async () => {},
  };
  return { ctx: ctx as unknown as WorkspaceContext, calls, rights };
}
test("seller operations bind store, actor and search term for each report", async () => {
  for (const view of Object.keys(reports)) {
    const { ctx, calls, rights } = mock();
    await operations(ctx, actor, { shopId, view, search: "query's value" });
    assert.deepEqual(calls[0].args.slice(0, 2), [shopId, actor]);
    assert.equal(rights[0], reports[view][0]);
    assert.match(calls[0].sql, /\$1/);
    assert.ok(!calls[0].sql.includes("query's value"));
  }
});
test("invalid reports, unknown stores and unauthorized reads do not query tables", async () => {
  const { ctx, calls } = mock();
  for (const view of ["constructor", "__proto__", "not-a-report"])
    assert.throws(() => operations(ctx, actor, { shopId, view }));
  assert.throws(() => operations(ctx, actor, { view: "stock" }));
  await assert.rejects(
    operations(ctx, actor, { view: "stock", shopId: skuId }),
  );
  assert.equal(calls.length, 0);
});
test("offer, production and quote submission require shop rights and bind actor and scope", async () => {
  for (const b of [
    {
      action: "production",
      data: { requestKey, orderId: skuId, next: "producing" },
    },
    {
      action: "offer",
      data: {
        requestKey,
        skuId,
        grantId: skuId,
        price: 50000,
        moq: 1,
        maxLot: 10,
        leadDays: 5,
      },
    },
    {
      action: "quote",
      data: {
        requestKey,
        rfqId: skuId,
        offerId: skuId,
        unitPrice: 50000,
        shipping: 0,
        expiresAt: "2030-01-01T00:00:00Z",
        deliveryAt: "2030-02-01T00:00:00Z",
        paymentDueAt: "2030-01-03T00:00:00Z",
        terms: "test",
      },
    },
  ]) {
    const { ctx, calls, rights } = mock();
    await submitOperation(ctx, actor, { ...b, shopId });
    assert.equal(rights[0], "listing.submit");
    if (b.action === "production") assert.ok(rights.includes("order.fulfill"));
    const write = calls.find((c) =>
      /^\s*(insert into enab.b2b_(offer|quote)|update enab.b2b_order)/i.test(
        c.sql,
      ),
    )!;
    assert.equal(write.args[0], shopId);
    assert.ok(write.args.includes(actor));
  }
});
test("seller cannot approve offers, complete orders or override identity", () => {
  const { ctx } = mock();
  for (const next of ["completed", "delivered", "approved", "cancelled"])
    assert.throws(() =>
      submitOperation(ctx, actor, {
        shopId,
        action: "production",
        data: { requestKey, orderId: skuId, next },
      }),
    );
  assert.throws(() =>
    submitOperation(ctx, actor, {
      shopId,
      actor,
      action: "production",
      data: { requestKey, orderId: skuId, next: "producing" },
    }),
  );
});
