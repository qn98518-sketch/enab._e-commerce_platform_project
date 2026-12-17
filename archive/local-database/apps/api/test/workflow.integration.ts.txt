import { randomUUID } from "node:crypto";
import { commerce } from "./commerce";
const { api, s, pool } = commerce();
it("T06/T07 delivers, partially refunds and reconciles across five sessions", async () => {
  const order = "seller/orders/" + s.orderId;
  await api()
    .post(order + "/confirm")
    .expect(201);
  await api()
    .post(order + "/prepare")
    .expect(201);
  const shipment = (
    await api()
      .post(order + "/shipments", { lineId: s.lineId, quantity: 2 })
      .expect(201)
  ).body.data;
  await api()
    .post("seller/shipments/" + shipment.id + "/handover", {
      receipt: randomUUID(),
      receivedBy: "Test carrier",
    })
    .expect(201);
  const path = "local/carrier/" + shipment.id + "/events";
  for (const type of ["in_transit", "delivered"]) {
    const data = {
      eventId: randomUUID(),
      time: new Date().toISOString(),
      type,
    };
    await api(s.carrier).post(path, data).expect(201);
    expect((await api(s.carrier).post(path, data)).body.data.duplicate).toBe(
      true,
    );
  }
  await api()
    .post(order + "/complete")
    .expect(201);
  const id = randomUUID();
  await api(s.buyer)
    .post("local/buyer/returns", {
      id,
      lineId: s.lineId,
      quantity: 1,
      reason: "One damaged bag",
    })
    .expect(201);
  await api()
    .post("seller/returns/" + id + "/evidence", {
      id: randomUUID(),
      evidence: "Received one unit",
    })
    .expect(201);
  await api(s.operations)
    .post("local/operations/returns/" + id + "/decision", {
      approve: true,
      reason: "Inspected",
    })
    .expect(201);
  await api(s.finance)
    .post("local/finance/returns/" + id + "/settle")
    .expect(201);
  await pool.query(
    "insert into local_payment_captures(event_id,order_id,order_reference,provider_reference,amount,currency,request_id) values ($1,$2,$3,$4,300000,'VND',$5)",
    [randomUUID(), s.orderId, "DEMO-" + s.orderId, randomUUID(), randomUUID()],
  );
  const settlement = {
    id: randomUUID(),
    storeId: s.storeId,
    from: "2020-01-01T00:00:00Z",
    to: "2099-01-01T00:00:00Z",
    fees: 15000,
    deductions: 0,
    basis: "Demo",
  };
  await api(s.finance)
    .post("local/finance/settlements", settlement)
    .expect(201);
  const totals = (await api().get("seller/finance/summary")).body.data;
  expect(totals).toMatchObject({
    gross: "300000",
    refunds: "150000",
    net: "135000",
    paid: "0",
  });
  const analytics = (await api().get("seller/analytics/products?productId=1"))
    .body.data;
  expect(analytics).toMatchObject({ units_sold: "2", returned_units: "1" });
}, 15000);
it("rejects direct identifiers even for an owner of another shop", async () => {
  const foreign = randomUUID();
  await pool.query("insert into stores(id,name) values($1,'Other')", [foreign]);
  try {
    await pool.query(
      "insert into memberships(user_id,store_id,role) values($1,$2,'owner')",
      [s.other.id, foreign],
    );
    const other = api(s.other);
    await other.get("seller/orders/" + s.orderId).expect(403);
    await other.get("seller/orders").set("X-Store-Id", s.storeId).expect(403);
    expect((await other.get("seller/orders")).body.data.items).toHaveLength(0);
    expect((await other.get("seller/finance/summary")).body.data.net).toBe("0");
    expect((await other.get("seller/notifications")).body.data.unread).toBe(0);
  } finally {
    await pool.query("delete from memberships where store_id=$1", [foreign]);
    await pool.query("delete from stores where id=$1", [foreign]);
  }
});
it("describes invalid fields and keeps private values out of errors", async () => {
  const invalid = await api()
    .post("seller/tickets", { description: "private note" })
    .expect(400);
  expect(invalid.body.error.fields.category.length).toBeGreaterThan(0);
  expect(invalid.text).not.toContain("private note");
});

it("correlates denied writes without reflecting private request data", async () => {
  const denied = await api(s.other)
    .post("seller/orders/" + s.orderId + "/confirm")
    .expect(403);
  const { rows } = await pool.query(
    "select * from audit_events where request_id=$1",
    [denied.headers["x-request-id"]],
  );
  expect(rows).toEqual([
    expect.objectContaining({
      result: "denied",
      actor_id: s.other.id,
      target_id: s.orderId,
      reason: "HTTP_403",
      created_at: expect.any(Date),
    }),
  ]);
  const invalid = await api()
    .post("seller/tickets", { privateMarker900: "privateMarker901" })
    .expect(400);
  expect(invalid.text).not.toContain("privateMarker");
  const events = await pool.query(
    "select * from audit_events where request_id=$1",
    [invalid.headers["x-request-id"]],
  );
  expect(events.rows[0].result).toBe("failed");
  expect(JSON.stringify(events.rows)).not.toContain("privateMarker");
});
