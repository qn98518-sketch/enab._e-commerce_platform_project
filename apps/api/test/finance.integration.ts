import { randomUUID } from "node:crypto";
import { commerce } from "./commerce";
import { localPool } from "../src/database/database";
const { s, pool, api } = commerce();
const f = "seller/finance/",
  op = "local/finance/";
it("restricts settlement details, preserves ledger and serializes payouts", async () => {
  const finance = api(s.finance);
  const id = randomUUID();
  await pool.query(
    "update seller_orders set status='completed',placed_at='2026-12-31T17:00:00Z' where id=$1",
    [s.orderId],
  );
  const returnId = randomUUID();
  await pool.query(
    "insert into return_requests(id,line_id,quantity,reason,status) values($1,$2,1,'Partial','approved')",
    [returnId, s.lineId],
  );
  await pool.query("insert into refunds values($1,$2,50000,'paid')", [
    randomUUID(),
    returnId,
  ]);
  const data = {
    storeId: s.storeId,
    from: "2027-01-01T00:00:00+07:00",
    to: "2099-01-01T00:00:00Z",
    fees: 15000,
    deductions: 0,
    basis: "Demo fee",
    id,
  };
  await api()
    .post(op + "settlements", data)
    .expect(403);
  await finance.post(op + "settlements", data).expect(409);
  await pool.query(
    "insert into local_payment_captures(event_id,order_id,order_reference,provider_reference,amount,currency,request_id) values ($1,$2,$3,$4,300000,'VND',$5)",
    [randomUUID(), s.orderId, "DEMO-" + s.orderId, randomUUID(), randomUUID()],
  );
  await finance.post(op + "settlements", data).expect(409);
  await pool.query(
    "insert into shipments(line_id,tracking,status) values($1,$2,'delivered')",
    [s.lineId, randomUUID()],
  );
  // Exactly midnight in Vietnam belongs to the next period only.
  await finance
    .post(op + "settlements", {
      ...data,
      from: "2026-12-01T00:00:00+07:00",
      to: data.from,
    })
    .expect(409);
  await finance.post(op + "settlements", { ...data, fees: 0.5 }).expect(400);
  const result = await finance.post(op + "settlements", data).expect(201);
  expect(result.body.data.net).toBe("235000");
  await finance.post(op + "settlements", data).expect(409);
  await api(s.other)
    .get(f + "settlements/" + id)
    .expect(403);
  await api(s.other)
    .get(f + "summary")
    .expect(403);
  const line = (
    await api()
      .get(f + "transactions")
      .expect(200)
  ).body.data[0];
  const issue = {
    id: randomUUID(),
    lineId: line.id,
    description: "Review fee",
    evidence: "Receipt",
  };
  await api()
    .post(f + "reconciliation-cases", issue)
    .expect(201);
  await api()
    .post(f + "reconciliation-cases", issue)
    .expect(409);
  const path = op + "settlements/" + id + "/payout",
    payment = { id: randomUUID(), last4: "1234" };
  await finance.post(path, payment).expect(409);
  const decision = op + "cases/" + issue.id + "/resolve";
  const adjustment = { adjustment: 1000, reason: "Approved fee correction" };
  await api().post(decision, adjustment).expect(403);
  await finance.post(decision, adjustment).expect(201);
  await finance.post(decision, adjustment).expect(409);
  const detail = (await api().get(f + "settlements/" + id)).body.data;
  expect(detail.net).toBe("236000");
  expect(detail.lines).toHaveLength(4);
  const runtime = localPool();
  try {
    await expect(
      runtime.query("delete from ledger where false"),
    ).rejects.toMatchObject({ code: "42501" });
  } finally {
    await runtime.end();
  }
  await pool.query(
    "update local_payment_captures set amount=1 where order_id=$1",
    [s.orderId],
  );
  await finance.post(path, payment).expect(409);
  await pool.query(
    "update local_payment_captures set amount=300000 where order_id=$1",
    [s.orderId],
  );
  const submitted = await Promise.all(
    Array.from({ length: 10 }, () => finance.post(path, payment).expect(201)),
  );
  const payout = submitted[0]!.body.data;
  expect(submitted.every(({ body }) => body.data.id === payout.id)).toBe(true);
  await finance.post(path, { ...payment, last4: "9999" }).expect(409);
  const callback = op + "payouts/" + payout.id + "/callback";
  await finance
    .post(callback, { reference: payout.provider_ref, result: "unknown" })
    .expect(201);
  await finance.post(path, { ...payment, id: randomUUID() }).expect(409);
  expect((await api().get(f + "summary")).body.data.paid).toBe("0");
  const success = () =>
    finance
      .post(callback, { reference: payout.provider_ref, result: "paid" })
      .expect(201);
  await pool.query("update payouts set amount=amount+1 where id=$1", [
    payout.id,
  ]);
  await finance
    .post(callback, { reference: payout.provider_ref, result: "paid" })
    .expect(409);
  expect((await api().get(f + "summary")).body.data.paid).toBe("0");
  await pool.query("update payouts set amount=amount-1 where id=$1", [
    payout.id,
  ]);
  expect(
    (await Promise.all([success(), success()]))
      .map((r) => r.body.data.duplicate)
      .sort(),
  ).toEqual([false, true]);
  expect((await api().get(f + "summary")).body.data.paid).toBe("236000");
  expect((await finance.post(path, payment).expect(201)).body.data.status).toBe(
    "paid",
  );
  expect(
    (
      await pool.query(
        "select id from audit_events where target_id=$1 and action='payout.initiated'",
        [payout.id],
      )
    ).rowCount,
  ).toBe(1);
  expect(
    (await api().get(f + "payouts/" + payout.id)).body.data.destination,
  ).toBe("****1234");
  expect(
    (
      await pool.query(
        "select * from audit_events where target_id=$1 and action='payout.paid'",
        [payout.id],
      )
    ).rowCount,
  ).toBe(1);
}, 15000);
