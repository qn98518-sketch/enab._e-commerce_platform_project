import "reflect-metadata";
import test from "node:test";
import assert from "node:assert/strict";
import type { Pool } from "pg";
import { HttpException } from "@nestjs/common";
import {
  sellerCommand,
  manualProofInput,
  manualProofDecision,
} from "@enab/shared/fulfilment";
import {
  FulfilmentService,
  decodeManualProof,
  fulfilmentFailure,
} from "../src/fulfilment";
import { notice } from "../src/inbox";
const actor = "00000000-0000-4000-8000-000000000001",
  order = "00000000-0000-4000-8000-000000000002",
  key = "00000000-0000-4000-8000-000000000003";
const command = {
  requestKey: key,
  expectedStatus: "pending",
  target: "confirmed",
  reason: "",
  carrier: "",
  tracking: "",
};
const proof = {
  requestKey: key,
  kind: "delivery",
  amount: null,
  reference: "UAT-01",
  occurredAt: "2026-12-19T20:00:00Z",
  note: "Fixture only",
  fileName: "evidence.pdf",
  mimeType: "application/pdf",
  base64: Buffer.from("%PDF-1.7\nfixture").toString("base64"),
};
const status = (n: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === n;
function fixture(errorCode?: string) {
  const calls: { sql: string; args: unknown[] }[] = [];
  let released = false;
  const c = {
    query: async (sql: string, args: unknown[] = []) => {
      calls.push({ sql, args });
      if (sql.includes("FROM enab.account"))
        return { rows: [{ id: actor }], rowCount: 1 };
      if (errorCode && sql.includes("command_seller_order"))
        throw Object.assign(Error("private SQL detail"), { code: errorCode });
      return { rows: [], rowCount: 0 };
    },
    release() {
      released = true;
    },
  };
  return {
    service: new FulfilmentService({
      connect: async () => c,
    } as unknown as Pool),
    calls,
    released: () => released,
  };
}
test("seller command rejects forged price, actor, delivered/completed and incomplete handover", () => {
  assert.equal(
    sellerCommand.safeParse({ ...command, price: 1 }).success,
    false,
  );
  assert.equal(
    sellerCommand.safeParse({ ...command, actorId: actor }).success,
    false,
  );
  for (const target of ["delivered", "completed"])
    assert.equal(
      sellerCommand.safeParse({ ...command, target }).success,
      false,
    );
  assert.equal(
    sellerCommand.safeParse({ ...command, target: "shipping" }).success,
    false,
  );
  assert.equal(
    sellerCommand.safeParse({ ...command, target: "cancelled" }).success,
    false,
  );
  assert.equal(
    sellerCommand.safeParse({
      ...command,
      target: "shipping",
      expectedStatus: "processing",
      carrier: "Manual UAT",
      tracking: "UAT-001",
    }).success,
    true,
  );
});
test("proof requires canonical bytes, allowed signature, strict scope and exact kind/amount form", () => {
  assert.equal(
    decodeManualProof(proof).bytes.subarray(0, 5).toString(),
    "%PDF-",
  );
  assert.throws(
    () =>
      decodeManualProof({
        ...proof,
        base64: Buffer.from("<html>fixture</html>").toString("base64"),
      }),
    status(400),
  );
  assert.throws(
    () => decodeManualProof({ ...proof, base64: proof.base64 + "A" }),
    status(400),
  );
  assert.throws(
    () =>
      decodeManualProof({
        ...proof,
        base64: Buffer.alloc(2097153, 1).toString("base64"),
      }),
    status(400),
  );
  assert.equal(
    manualProofInput.safeParse({ ...proof, reviewedBy: actor }).success,
    false,
  );
  assert.equal(
    manualProofInput.safeParse({ ...proof, fileName: "../evidence.pdf" })
      .success,
    false,
  );
  assert.equal(
    manualProofInput.safeParse({ ...proof, kind: "cod_receipt" }).success,
    false,
  );
  assert.equal(
    manualProofInput.safeParse({ ...proof, kind: "cod_receipt", amount: 50200 })
      .success,
    true,
  );
  assert.equal(
    manualProofDecision.safeParse({ decision: "approved", reason: "" }).success,
    false,
  );
});
test("command sets verified actor transaction-locally and passes parameters without direct status/payment mutation", async () => {
  const f = fixture();
  await f.service.command(actor, order, command);
  assert.deepEqual(f.calls.find((c) => c.sql.includes("set_config"))?.args, [
    actor,
  ]);
  assert.deepEqual(
    f.calls.find((c) => c.sql.includes("command_seller_order"))?.args,
    [order, "pending", "confirmed", "", "", "", key],
  );
  assert.equal(
    f.calls.some((c) =>
      /UPDATE enab.sales_order|INSERT INTO enab.payment/.test(c.sql),
    ),
    false,
  );
  assert.equal(f.calls.at(-1)?.sql, "COMMIT");
  assert.equal(f.released(), true);
  const invalid = fixture();
  assert.throws(
    () => invalid.service.command(actor, order, { ...command, target: "completed" }),
    status(400),
  );
  assert.equal(invalid.calls.length, 0);
});
test("denial, stale-state and schema failures roll back with safe statuses and release connection", async () => {
  for (const [code, n] of [
    ["42501", 403],
    ["40001", 409],
    ["P0001", 409],
    ["23505", 409],
    ["22023", 400],
    ["42883", 503],
    ["55P03", 503],
    ["57014", 503],
  ] as const) {
    const f = fixture(code);
    await assert.rejects(
      f.service.command(actor, order, command),
      (e) =>
        status(n)(e) && !String((e as Error).message).includes("private SQL"),
    );
    assert.equal(f.calls.at(-1)?.sql, "ROLLBACK");
    assert.equal(f.released(), true);
  }
});
test("review rejects forged ownership/amount and treats repeated database decision as authoritative", async () => {
  const f = fixture();
  assert.throws(
    () => f.service.decide(actor, key, {
      decision: "approved",
      reason: "Verified",
      amount: 1,
    }),
    status(400),
  );
  assert.equal(f.calls.length, 0);
  await f.service.decide(actor, key, {
    decision: "rejected",
    reason: "Missing receipt",
  });
  assert.deepEqual(
    f.calls.find((c) => c.sql.includes("decide_manual_order_proof"))?.args,
    [key, "rejected", "Missing receipt"],
  );
  assert.throws(
    () => fulfilmentFailure(Object.assign(Error("private"), { code: "23514" })),
    status(400),
  );
});
test("order notices expose only an internal order target and known Vietnamese status", () => {
  const n = notice({
    id: key,
    createdAt: "2026-12-19T20:00:00Z",
    readAt: null,
    body: JSON.stringify({
      kind: "order",
      orderId: order,
      orderNumber: "10",
      status: "delivered",
      seller: false,
    }),
  });
  assert.equal(n.orderId, order);
  assert.match(n.title, /chờ đối soát COD/);
  assert.equal(n.conversationId, null);
  assert.equal(n.seller, false);
  assert.equal(n.body, "Mã đơn EN-10");
  const bad = notice({
    id: key,
    createdAt: "2026-12-19T20:00:00Z",
    readAt: null,
    body: JSON.stringify({
      kind: "order",
      orderId: "https://outside.invalid",
      status: "completed",
    }),
  });
  assert.equal(bad.orderId, null);
});
