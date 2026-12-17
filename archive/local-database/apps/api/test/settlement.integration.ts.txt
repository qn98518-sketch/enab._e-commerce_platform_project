import { randomBytes, randomUUID } from "node:crypto";
import request from "supertest";
import { Capture, captureSignature } from "../src/settlement/contracts";
import { commerce } from "./commerce";

const { api, app, pool, s } = commerce();
const key = randomBytes(32);
const originalKey = process.env.ENAB_PARTNER_KEY;
const order = "local/finance/orders/" + s.orderId;
const buyerStatus = "local/buyer/orders/" + s.orderId + "/payment";
const event = (): Capture => ({
  eventId: randomUUID(),
  orderId: s.orderId,
  orderReference: "DEMO-" + s.orderId,
  providerReference: randomUUID(),
  amount: 300_000,
  currency: "VND",
  signedAt: new Date().toISOString(),
});
function submit(body: Capture, signature = captureSignature(body, key)) {
  return request(app().getHttpServer())
    .post("/api/local/partner/payment-events")
    .set("x-enab-signature", signature)
    .send(body);
}

beforeAll(async () => {
  process.env.ENAB_PARTNER_KEY = key.toString("hex");
  await pool.query(
    "update seller_orders set payment_status='unpaid', captured=0 where id=$1",
    [s.orderId],
  );
});
afterAll(() => {
  if (originalKey === undefined) delete process.env.ENAB_PARTNER_KEY;
  else process.env.ENAB_PARTNER_KEY = originalKey;
});

it("holds an unpaid order through bounded timeout recovery and rejects forged or mismatched captures", async () => {
  await api(s.other).get(buyerStatus).expect(403);
  await api(s.buyer)
    .get(buyerStatus)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data.state).toBe("unpaid");
    });
  const payload = { attemptId: randomUUID() };
  const timeoutPath = order + "/payment-timeouts";
  await api(s.owner).post(timeoutPath, payload).expect(403);
  await api(s.finance)
    .post(timeoutPath, payload)
    .expect(201)
    .expect(({ body }) => {
      expect(body.data).toMatchObject({
        state: "verifying",
        attempts: 1,
        retryDue: false,
      });
    });
  await api(s.finance).post(timeoutPath, payload).expect(201);
  await api(s.finance)
    .post(timeoutPath, { attemptId: randomUUID() })
    .expect(409);
  for (const attempt of [2, 3]) {
    await pool.query(
      "update local_payment_verification_attempts set recorded_at=clock_timestamp()-interval '1 minute' where order_id=$1",
      [s.orderId],
    );
    await api(s.finance)
      .post(timeoutPath, { attemptId: randomUUID() })
      .expect(201)
      .expect(({ body }) => {
        expect(body.data).toMatchObject({
          state: attempt === 2 ? "verifying" : "manual_review",
          attempts: attempt,
        });
      });
  }
  await api(s.finance)
    .post(timeoutPath, { attemptId: randomUUID() })
    .expect(201)
    .expect(({ body }) => {
      expect(body.data.attempts).toBe(3);
    });
  await submit(event(), "00".repeat(32)).expect(401);
  await submit({ ...event(), signedAt: "2020-01-01T00:00:00Z" }).expect(401);
  await submit({ ...event(), orderId: randomUUID() }).expect(403);
  await submit({ ...event(), orderReference: "OTHER" }).expect(409);
  await submit({ ...event(), amount: 300_001 }).expect(409);
  await request(app().getHttpServer())
    .post("/api/local/partner/payment-events")
    .send({ ...event(), currency: "USD" })
    .expect(400);
  await api(s.buyer)
    .get(buyerStatus)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data.state).toBe("manual_review");
    });

  const capture = event();
  const results = [];
  for (let i = 0; i < 10; i++) results.push(submit(capture));
  const statuses = await Promise.all(results.map((r) => r.expect(201)));
  expect(statuses.filter(({ body }) => !body.data.duplicate)).toHaveLength(1);
  await submit({ ...capture, providerReference: randomUUID() }).expect(409);
  await submit({ ...capture, eventId: randomUUID() }).expect(409);
  await api(s.buyer)
    .get(buyerStatus)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data).toEqual({ state: "captured", captured: "300000" });
    });
  const persisted = await pool.query(
    "select request_id,provider_reference from local_payment_captures where order_id=$1",
    [s.orderId],
  );
  expect(persisted.rows).toEqual([
    {
      request_id: statuses.find(({ body }) => !body.data.duplicate)!.headers[
        "x-request-id"
      ],
      provider_reference: capture.providerReference,
    },
  ]);
});

it("reconciles linked records and marks shipment and payout differences", async () => {
  const path = order + "/reconciliation";
  await api(s.owner).get(path).expect(403);
  await api(s.finance)
    .get(path)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data).toMatchObject({
        readyToClose: false,
        references: [expect.objectContaining({ kind: "payment" })],
        issues: [{ code: "ORDER_NOT_COMPLETED", target: s.orderId }],
      });
    });
  await pool.query("update seller_orders set status='completed' where id=$1", [
    s.orderId,
  ]);
  await api(s.finance)
    .get(path)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data.issues).toEqual([
        { code: "SALE_LEDGER_MISMATCH", target: s.orderId },
        { code: "SHIPMENT_NOT_DELIVERED", target: s.lineId },
      ]);
    });
  const settlement = randomUUID();
  const payout = randomUUID();
  const claim = randomUUID();
  const refund = randomUUID();
  await pool.query(
    "insert into shipments(line_id,tracking,status) values($1,$2,'delivered')",
    [s.lineId, randomUUID()],
  );
  await pool.query(
    "insert into return_requests(id,line_id,quantity,reason,status) values($1,$2,1,'Fixture','approved')",
    [claim, s.lineId],
  );
  await pool.query(
    "insert into refunds(id,return_id,amount,status) values($1,$2,150000,'paid')",
    [refund, claim],
  );
  await pool.query(
    "insert into settlements(id,store_id,start_at,end_at,status) values($1,$2,now()-interval '1 day',now()+interval '1 day','paid')",
    [settlement, s.storeId],
  );
  await pool.query(
    "insert into ledger(id,settlement_id,order_id,kind,amount,reason) values($1,$2,$3,'sale',300000,'Fixture')",
    [randomUUID(), settlement, s.orderId],
  );
  await pool.query(
    "insert into payouts(id,settlement_id,amount,provider_ref,destination_last4,status) values($1,$2,140000,$3,'0000','paid')",
    [payout, settlement, randomUUID()],
  );
  await api(s.finance)
    .get(path)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data).toMatchObject({
        readyToClose: false,
        issues: [
          { code: "PAYOUT_LEDGER_MISMATCH", target: payout },
          { code: "REFUND_LEDGER_MISMATCH", target: refund },
        ],
      });
    });
  await pool.query(
    "insert into ledger(id,settlement_id,order_id,kind,amount,reason) values($1,$2,$3,'refund',-150000,'Fixture')",
    [refund, settlement, s.orderId],
  );
  await pool.query("update payouts set amount=150000 where id=$1", [payout]);
  await api(s.finance)
    .get(path)
    .expect(200)
    .expect(({ body }) => {
      expect(body.data).toMatchObject({ readyToClose: true, issues: [] });
      expect(
        body.data.references.map(({ kind }: { kind: string }) => kind),
      ).toEqual(["payment", "payout", "refund", "shipment"]);
      expect(JSON.stringify(body.data)).not.toContain("destination");
    });
});
