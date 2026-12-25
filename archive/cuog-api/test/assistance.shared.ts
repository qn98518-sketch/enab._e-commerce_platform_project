process.env.ENAB_DATABASE = "shared";
import { randomUUID } from "node:crypto";
import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createApp } from "../src/bootstrap";
import { fixture } from "../src/shared/fixture";
import { localPool } from "../src/database/database";
if (process.env.ENAB_FRESH_DB !== "1" || process.env.NODE_ENV !== "test")
  throw Error("Use test-fresh-db.ps1");
const pool = localPool(true);
let app: INestApplication;
type Demo = Awaited<ReturnType<typeof fixture>>;
let a: Demo, b: Demo;
const slots = "/api/seller/assistance/slots",
  bookings = "/api/seller/assistance/requests",
  ops = "/api/local/operations/assistance/slots";
beforeAll(async () => {
  a = await fixture(pool);
  b = await fixture(pool);
  app = await createApp();
  await app.init();
}, 20000);
afterAll(async () => {
  await app?.close();
  await pool.end();
});
function api(user: Demo["owner"]) {
  const http = request(app.getHttpServer());
  const auth = "Bearer " + user.token;
  return {
    get: (path: string) => http.get(path).set("Authorization", auth),
    post: (path: string, data: object) =>
      http.post(path).set("Authorization", auth).send(data),
    cancel: (id: string) =>
      http.delete(bookings + "/" + id).set("Authorization", auth),
  };
}
function offer(service: string, capacity = 1) {
  return {
    partner: "Demo " + randomUUID(),
    service,
    capacity,
    feeVnd: 45000,
    startsAt: new Date(Date.now() + 86400000).toISOString(),
    endsAt: new Date(Date.now() + 90000000).toISOString(),
  };
}
async function publish(service: string, capacity = 1) {
  const body = offer(service, capacity);
  const result = await api(a.operations).post(ops, body).expect(201);
  return {
    requestKey: randomUUID(),
    slotId: result.body.data.id as string,
    expectedFeeVnd: body.feeVnd,
  };
}
test("empty catalogue, authenticated owners, operations-only publishing and validation", async () => {
  await request(app.getHttpServer()).get(slots).expect(401);
  await api(a.buyer).get(slots).expect(403);
  await api(a.other).get(bookings).expect(403);
  expect((await api(a.owner).get(slots).expect(200)).body.data.items).toEqual(
    [],
  );
  await api(a.owner).post(ops, offer("listing")).expect(403);
  await api(a.operations).post(ops, offer("other")).expect(400);
  await api(a.operations).post(ops, offer("packing", 0)).expect(400);
  await api(a.operations)
    .post(ops, { ...offer("listing"), startsAt: "2020-01-01T00:00:00Z" })
    .expect(400);
  await api(a.owner)
    .post(bookings, {
      slotId: randomUUID(),
      requestKey: randomUUID(),
      expectedFeeVnd: 0,
    })
    .expect(409);
});
test("listing quote, tenant isolation, retry, duplicate rollback and cancellation", async () => {
  const q = await publish("listing", 2);
  const owner = api(a.owner);
  const catalog = (await owner.get(slots).expect(200)).body.data.items;
  expect(catalog).toContainEqual(
    expect.objectContaining({
      id: q.slotId,
      service: "listing",
      feeVnd: 45000,
      remaining: 2,
      status: "available",
      startsAt: expect.any(String),
      endsAt: expect.any(String),
    }),
  );
  await api(a.buyer).post(bookings, q).expect(403);
  await owner.post(bookings, { ...q, shopId: b.storeId }).expect(400);
  await owner.post(bookings, { ...q, expectedFeeVnd: 1 }).expect(409);
  const results = await Promise.all([
    owner.post(bookings, q).expect(201),
    owner.post(bookings, q).expect(201),
  ]);
  const id = results[0].body.data.id;
  expect(results[1].body.data.id).toEqual(id);
  await owner.post(bookings, { ...q, requestKey: randomUUID() }).expect(409);
  await owner.post(bookings, { ...q, expectedFeeVnd: 0 }).expect(409);
  expect((await owner.get(slots)).body.data.items).toContainEqual(
    expect.objectContaining({ id: q.slotId, remaining: 1 }),
  );
  await api(b.owner).cancel(id).expect(403);
  expect((await api(b.owner).get(bookings)).body.data.items).toEqual([]);
  await owner.cancel(id).expect(200);
  await owner.cancel(id).expect(200);
  expect((await owner.get(slots)).body.data.items).toContainEqual(
    expect.objectContaining({ id: q.slotId, remaining: 2 }),
  );
  expect((await owner.get(bookings)).body.data.items).toEqual([
    expect.objectContaining({ status: "cancelled", id }),
  ]);
  expect(
    (
      await pool.query(
        "select action from enab.audit_event where entity_id=$1 order by action",
        [id],
      )
    ).rows,
  ).toEqual([
    { action: "assistance.cancelled" },
    { action: "assistance.reserved" },
  ]);
});
test("packing has exactly one winner, reports full and can be rebooked after release", async () => {
  const q = await publish("packing");
  const users = [api(a.owner), api(b.owner)];
  const results = await Promise.all(
    users.map((user) => user.post(bookings, q)),
  );
  expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
  const winner = results.findIndex((r) => r.status === 201);
  const loser = 1 - winner;
  expect(results[loser]!.body.error.fields.slotId[0]).toMatch(/capacity/);
  expect((await users[loser]!.get(slots)).body.data.items).toContainEqual(
    expect.objectContaining({ id: q.slotId, status: "full", remaining: 0 }),
  );
  await users[winner]!.cancel(results[winner]!.body.data.id).expect(200);
  await users[loser]!.post(bookings, q).expect(201);
});
test("a stale selection cannot reserve a started slot", async () => {
  const q = await publish("listing");
  await pool.query(
    "update cuog.assistance_slot set starts_at=now()-interval '1 minute' where id=$1",
    [q.slotId],
  );
  await api(a.owner).post(bookings, q).expect(409);
  expect((await api(a.owner).get(slots)).body.data.items).not.toContainEqual(
    expect.objectContaining({ id: q.slotId }),
  );
});
