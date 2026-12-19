process.env.ENAB_DATABASE = "shared";
import { createApp } from "../src/bootstrap";
import { localPool } from "../src/database/database";
import { fixture } from "../src/shared/fixture";
import { refresh } from "../src/shared/refresh";
import { hashToken } from "../src/auth/session.service";
import request from "supertest";
import { INestApplication } from "@nestjs/common";
if (process.env.ENAB_FRESH_DB !== "1" || process.env.NODE_ENV !== "test")
  throw Error("Use test-fresh-db.ps1");
const pool = localPool(true);
let app: INestApplication;
let s: Awaited<ReturnType<typeof fixture>>;
beforeAll(async () => {
  s = await fixture(pool);
  app = await createApp();
  await app.init();
}, 20000);
afterAll(async () => {
  await app?.close();
  await pool.end();
});
function get(path: string, who: { token: string } = s.owner) {
  return request(app.getHttpServer())
    .get("/api/" + path)
    .set("Authorization", "Bearer " + who.token);
}
test("buyer cannot fulfill or access shop", async () => {
  await get("stores/" + s.storeId + "/access").expect(200);
  await get("seller/orders", s.buyer).expect(403);
  expect(
    (await pool.query("select held from enab.sku where id=$1", [s.skuId]))
      .rows[0].held,
  ).toBe(2);
});
test("shared read endpoints", async () => {
  const failures = [];
  for (const path of [
    "preferences",
    "tickets",
    "delegations",
    "orders",
    "orders/" + s.orderId,
    "returns",
    "notifications",
    "conversations",
    "finance/summary",
    "finance/expenses",
    "finance/profit",
    "finance/transactions",
    "finance/settlements",
    "finance/payouts",
    "promotions",
    "reviews",
    "analytics/products?productId=" + s.product,
  ]) {
    const res = await get("seller/" + path);
    if (res.status !== 200) failures.push([path, res.status]);
  }
  expect(failures).toEqual([]);
});
import { randomUUID } from "node:crypto";
async function post(
  path: string,
  body: object,
  who: { token: string } = s.owner,
  status?: number,
) {
  const res = await request(app.getHttpServer())
    .post("/api/" + path)
    .set("Authorization", "Bearer " + who.token)
    .send(body);
  if (status) expect(res.status).toBe(status);
  else if (res.status >= 300) throw Error(path + " returned " + res.status);
  return res.body.data;
}
const instant = (days = 0) =>
  new Date(Date.now() + days * 86400000).toISOString();
test("refresh preserves the revision and resumes B8 and B9 with fresh one-hour sessions", async () => {
  const demo = await fixture(pool);
  const id = randomUUID();
  await post(
    "seller/drafts",
    { id, storeId: demo.storeId, name: "Resume" },
    demo.owner,
  );
  await request(app.getHttpServer())
    .patch("/api/seller/drafts/" + id)
    .set("Authorization", "Bearer " + demo.owner.token)
    .send({ revision: 1, name: "Saved" })
    .expect(200);
  await pool.query(
    "update public.local_sessions set expires_at=now() where user_id=$1",
    [demo.owner.id],
  );
  await pool.query(
    "update public.local_sessions set revoked_at=now() where user_id=$1",
    [demo.other.id],
  );
  const updated = await refresh(pool, demo.storeId);
  for (const key of [
    "storeId",
    "orderId",
    "cancelled",
    "skuId",
    "lineId",
    "product",
  ] as const)
    expect(updated[key]).toBe(demo[key]);
  for (const role of [
    "owner",
    "other",
    "buyer",
    "operations",
    "finance",
    "carrier",
  ] as const) {
    const account = updated[role];
    expect(account.id).toBe(demo[role].id);
    expect(account.token !== demo[role].token).toBe(true);
    expect((await get("me", account).expect(200)).body.data.userId).toBe(
      account.id,
    );
    expect(
      (
        await pool.query(
          "select 1 from public.local_sessions where digest=$1 and expires_at-created_at=interval '1 hour'",
          [hashToken(account.token)],
        )
      ).rowCount,
    ).toBe(1);
  }
  await get("me", demo.owner).expect(401);
  await get("me", demo.other).expect(401);
  await get("me", demo.buyer).expect(200);
  expect(
    (await get("seller/drafts/" + id, updated.owner).expect(200)).body.data,
  ).toMatchObject({ revision: 2, name: "Saved" });
  await get("seller/drafts/" + id, updated.other).expect(403);
  const grant = await post(
    "seller/delegations",
    {
      draftId: id,
      email: updated.other.id + "@example.test",
      permission: "edit",
      days: 7,
    },
    updated.owner,
    201,
  );
  const again = await refresh(pool, demo.storeId);
  await post(
    "delegations/" + grant.id + "/accept",
    { token: grant.localToken },
    again.other,
    200,
  );
  await get("seller/drafts/" + id, again.other).expect(200);
});
test("refresh rejects unknown shops and locked demo identities without issuing sessions", async () => {
  const demo = await fixture(pool);
  const count = async () =>
    (await pool.query("select count(*) from public.local_sessions")).rows[0]
      .count;
  const before = await count();
  await expect(refresh(pool, "bad")).rejects.toThrow();
  await expect(refresh(pool, randomUUID())).rejects.toThrow();
  await pool.query("update enab.account set status='locked' where id=$1", [
    demo.other.id,
  ]);
  await expect(refresh(pool, demo.storeId)).rejects.toThrow();
  expect(await count()).toBe(before);
});
test("draft and restricted vouchers", async () => {
  await post("seller/drafts", {
    id: randomUUID(),
    storeId: s.storeId,
    name: "Test bag",
  });
  const id = randomUUID();
  await post("seller/promotions", {
    id,
    title: "Sale",
    from: instant(-1),
    to: instant(1),
    percent: 10,
    budget: 100000,
    funding: "seller",
    skus: [s.skuId],
  });
  await post("seller/promotions/" + id + "/publish", {}, s.other, 403);
  await post("seller/promotions/" + id + "/publish", {});
  await post("seller/promotions/" + id + "/stop", {});
});
test("fulfillment, delivery and review", async () => {
  const base = "seller/orders/" + s.orderId + "/";
  await post(base + "confirm", {});
  await post(base + "prepare", {});
  await post(base + "shipments", { lineId: s.lineId, quantity: 2 });
  const parcel = (
    await pool.query("select id from enab.shipment where order_id=$1", [
      s.orderId,
    ])
  ).rows[0].id;
  await post("seller/shipments/" + parcel + "/handover", {
    receivedBy: "Carrier",
    receipt: "received",
  });
  for (const type of ["in_transit", "delivered"]) {
    await new Promise((resolve) => setTimeout(resolve, 25));
    await post(
      "local/carrier/" + parcel + "/events",
      { time: instant(), type, eventId: randomUUID() },
      s.carrier,
    );
  }
  await post(base + "complete", {}, s.owner, 403);
  await post(
    "local/operations/orders/" + s.orderId + "/complete",
    {},
    s.operations,
  );
  await post(
    "local/buyer/reviews",
    { lineId: s.lineId, rating: 5, body: "Good" },
    s.buyer,
  );
  await post("seller/reviews/" + s.lineId + "/reply", { body: "Thank you" });
});
test("cost, settlement and payout approval", async () => {
  await post("seller/finance/expenses", {
    id: randomUUID(),
    incurredAt: instant(),
    description: "Packing",
    amount: 1000,
  });
  const id = randomUUID(),
    payout = randomUUID();
  const path = "local/finance/settlements";
  await post(
    path,
    {
      id,
      storeId: s.storeId,
      from: instant(-1),
      to: instant(1),
      fees: 5000,
      deductions: 0,
      basis: "Local fees",
    },
    s.finance,
  );
  await post(
    path + "/" + id + "/payout",
    { id: payout, last4: "1234" },
    s.finance,
    409,
  );
  await post(path + "/" + id + "/approve", {}, s.finance);
  await post(
    path + "/" + id + "/payout",
    { id: payout, last4: "1234" },
    s.finance,
  );
  await post(
    "local/finance/payouts/" + payout + "/callback",
    { reference: "MOCK-" + payout, result: "paid" },
    s.finance,
  );
  expect(
    (await pool.query("select status from enab.settlement where id=$1", [id]))
      .rows[0].status,
  ).toBe("paid");
});
test("delegation is restricted to the invited helper and revocable", async () => {
  const draftId = randomUUID();
  await post("seller/drafts", {
    id: draftId,
    storeId: s.storeId,
    name: "Helper bag",
  });
  const grant = await post("seller/delegations", {
    draftId,
    email: s.other.id + "@example.test",
    permission: "edit",
    days: 7,
  });
  await post(
    "delegations/" + grant.id + "/accept",
    { token: grant.localToken },
    s.buyer,
    403,
  );
  await post(
    "delegations/" + grant.id + "/accept",
    { token: grant.localToken },
    s.other,
  );
  await get("seller/drafts/" + draftId, s.other).expect(200);
  await post("seller/delegations/" + grant.id + "/revoke", {
    reason: "Finished",
  });
  await get("seller/drafts/" + draftId, s.other).expect(403);
});
test("support and private messages", async () => {
  const id = randomUUID();
  await post("seller/tickets", {
    id,
    storeId: s.storeId,
    category: "Listing",
    description: "Help",
  });
  await post(
    "support/tickets/" + id + "/messages",
    { id: randomUUID(), message: "Checking", status: "answered" },
    s.operations,
  );
  await pool.query(
    "insert into enab.conversation(id,buyer_id,shop_id,order_id) values($1,$2,$3,$4)",
    [id, s.buyer.id, s.storeId, s.orderId],
  );
  const path = "local/buyer/conversations/" + id + "/messages";
  await post(path, { id: randomUUID(), body: "Hello" }, s.other, 403);
  await post(path, { id: randomUUID(), body: "Hello" }, s.buyer);
  await get("seller/conversations/" + id + "/messages").expect(200);
});
test("partial refund and overclaim rejection", async () => {
  const id = randomUUID();
  await post(
    "local/buyer/returns",
    { id, lineId: s.lineId, quantity: 1, reason: "Damage" },
    s.buyer,
  );
  await post(
    "local/buyer/returns",
    { id: randomUUID(), lineId: s.lineId, quantity: 2, reason: "Damage" },
    s.buyer,
    409,
  );
  await post("seller/returns/" + id + "/respond", { response: "Reviewing" });
  await post(
    "local/operations/returns/" + id + "/decision",
    { approve: true, reason: "Verified" },
    s.operations,
  );
  await post("local/finance/returns/" + id + "/settle", {}, s.finance);
  expect(
    (
      await pool.query(
        "select amount from enab.refund where case_id=$1 and status=$2",
        [id, "succeeded"],
      )
    ).rows[0].amount,
  ).toBe("150000");
});
