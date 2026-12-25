import { randomUUID } from "node:crypto";
import { commerce } from "./commerce";
const { s, pool, api } = commerce();
const base = "seller/orders",
  order = base + "/" + s.orderId;
it("scopes search, counts, recipient and mutations", async () => {
  const list = await api()
    .get(base + "?status=pending&reference=" + s.orderId)
    .expect(200);
  expect(list.body.data.pending).toBe(1);
  expect(list.body.data.items).toHaveLength(1);
  expect(list.text).not.toContain("Demo buyer");
  expect(
    (await api().get(base + "?from=2099-01-01T00:00:00Z")).body.data.items,
  ).toHaveLength(0);
  await api(s.other).get(order).expect(403);
  await api(s.other)
    .post(order + "/confirm")
    .expect(403);
  await api()
    .post(base + "/" + s.cancelled + "/confirm")
    .expect(409);
  expect((await api().get(order)).body.data.lines[0].quantity).toBe(2);
});
it("serializes changes, preserves tracking and enforces verified carrier transitions", async () => {
  await api()
    .post(order + "/prepare")
    .expect(409);
  const confirm = () => api().post(order + "/confirm");
  expect(
    (await Promise.all([confirm(), confirm()])).map((r) => r.status).sort(),
  ).toEqual([201, 409]);
  await api()
    .post(order + "/prepare")
    .expect(201);
  const pack = () =>
    api().post(order + "/shipments", { lineId: s.lineId, quantity: 2 });
  process.env.MOCK_CARRIER_DOWN = "true";
  try {
    await pack().expect(503);
  } finally {
    delete process.env.MOCK_CARRIER_DOWN;
  }
  const { id, tracking } = (await pack().expect(201)).body.data;
  expect((await pack()).body.data.tracking).toBe(tracking);
  const url = "seller/shipments/" + id;
  await api()
    .post(url + "/pickup", { slot: "2099-01-01T00:00:00Z" })
    .expect(409);
  process.env.MOCK_PICKUP = "true";
  try {
    const slot = (await api().get(url + "/pickup")).body.data.slots[0];
    await api()
      .post(url + "/pickup", { slot })
      .expect(201);
  } finally {
    delete process.env.MOCK_PICKUP;
  }
  const receipt = randomUUID();
  await api()
    .post(url + "/handover", { receipt, receivedBy: "Demo" })
    .expect(201);
  expect((await api().get(order + "/shipments")).body.data[0].receipt).toBe(
    receipt,
  );
  const route = "local/carrier/" + id + "/events";
  const event = (type: string) => ({
    type,
    time: new Date().toISOString(),
    eventId: randomUUID(),
    reason: "Test",
  });
  const start = event("in_transit");
  await api().post(route, start).expect(403);
  const carrier = api(s.carrier);
  await carrier.post(route, start).expect(201);
  expect((await carrier.post(route, start)).body.data.duplicate).toBe(true);
  await carrier.post(route, event("failed")).expect(201);
  expect(
    (await pool.query("select stock from skus where id=$1", [s.skuId])).rows[0]
      .stock,
  ).toBe(10);
  await carrier.post(route, event("in_transit")).expect(201);
  await carrier.post(route, event("delivered")).expect(201);
  await carrier.post(route, { ...start, eventId: randomUUID() }).expect(409);
  expect((await api().get(url + "/events")).body.data).toHaveLength(4);
  await api()
    .post(order + "/complete")
    .expect(201);
  expect((await api().get(order)).body.data.status).toBe("completed");
});
