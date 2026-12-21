import test from "node:test";
import assert from "node:assert/strict";
import {
  delegationInvite,
  delegationSave,
  sellerPromotion,
  parcelInput,
  parcelProofInput,
  financeProofInput,
  financeDecision,
} from "@enab/shared/seller-tools";
import { productFields } from "@enab/shared/workspace";
import { notice } from "../src/inbox";
const id = "00000000-0000-4000-8000-000000000001",
  other = "00000000-0000-4000-8000-000000000002";
const inv = {
  requestKey: id,
  draftId: id,
  email: "qa@example.invalid",
  permission: "edit",
  days: 7,
};

test("invitation duration, task scope and authority cannot be forged", () => {
  assert.ok(delegationInvite.safeParse(inv).success);
  for (const extra of [
    { days: 90 },
    { role: "admin" },
    { expiresAt: "2099-01-01" },
    { permission: "publish" },
    { helperId: other },
  ])
    assert.equal(
      delegationInvite.safeParse({ ...inv, ...extra }).success,
      false,
    );
});
test("helper save rejects private evidence and privileged actions", () => {
  const data = productFields.parse({
      name: "",
      category: "",
      description: "",
      image: "",
      alt: "",
      sku: "",
      price: 0,
      stock: 0,
      madeToOrderCapacity: 0,
    }),
    { originEvidenceIds, ...shared } = data;
  assert.ok(delegationSave.safeParse({ revision: 1, data: shared }).success);
  assert.equal(delegationSave.safeParse({ revision: 1, data }).success, false);
  assert.equal(
    delegationSave.safeParse({ revision: 1, data: shared, submit: true })
      .success,
    false,
  );
});
test("promotions compare instants, cap budgets, unique SKUs and seller funding", () => {
  const p = {
    requestKey: id,
    code: "QA",
    title: "QA",
    startsAt: "2026-12-20T23:00:00-05:00",
    endsAt: "2026-12-21T05:00:00Z",
    percent: 10,
    minimum: 0,
    cap: 100,
    budget: 1000,
    maxUses: 10,
    perUser: 1,
    skus: [id],
    funding: "seller",
  };
  assert.ok(sellerPromotion.safeParse(p).success);
  for (const extra of [
    { endsAt: "2026-12-21T03:00:00Z" },
    { cap: 1001 },
    { skus: [id, id] },
    { perUser: 11 },
    { funding: "platform" },
  ])
    assert.equal(sellerPromotion.safeParse({ ...p, ...extra }).success, false);
});
test("parcels reject duplicate/negative/fractional allocations", () => {
  const p = {
    requestKey: id,
    carrier: "QA",
    tracking: "QA",
    items: [{ itemId: id, quantity: 1 }],
  };
  assert.ok(parcelInput.safeParse(p).success);
  for (const items of [
    [{ itemId: id, quantity: 0 }],
    [{ itemId: id, quantity: 1.5 }],
    [
      { itemId: id, quantity: 1 },
      { itemId: id, quantity: 1 },
    ],
  ])
    assert.equal(parcelInput.safeParse({ ...p, items }).success, false);
});
test("proof type requires exact references and rejects fake paid flag", () => {
  const p = {
    requestKey: id,
    kind: "destination",
    destinationId: id,
    amount: 0,
    reference: "QA",
    note: "Only QA",
    occurredAt: "2026-12-20T00:00:00Z",
    attachment: {
      filename: "a.pdf",
      content: "data:application/pdf;base64,JVBERi0=",
    },
  };
  assert.ok(financeProofInput.safeParse(p).success);
  assert.equal(
    financeProofInput.safeParse({ ...p, status: "approved" }).success,
    false,
  );
  assert.equal(
    financeProofInput.safeParse({ ...p, settlementId: other }).success,
    false,
  );
  assert.equal(
    financeProofInput.safeParse({
      ...p,
      kind: "entry",
      entryKind: "adjustment",
    }).success,
    false,
  );
  assert.equal(
    financeDecision.safeParse({
      decision: "approved",
      reason: "valid",
      verified: true,
    }).success,
    false,
  );
});
test("shipment proof cannot restock on failed delivery", () => {
  const p = {
    requestKey: id,
    shipmentId: id,
    event: "failed",
    restock: true,
    reference: "QA",
    note: "Only QA",
    occurredAt: "2026-12-20T00:00:00Z",
    attachment: { filename: "a.pdf", content: "QA" },
  };
  assert.equal(parcelProofInput.safeParse(p).success, false);
  assert.ok(parcelProofInput.safeParse({ ...p, event: "returned" }).success);
});
test("seller notification paths are built from bounded kind and valid UUID only", () => {
  const n = notice({
    id,
    body: JSON.stringify({
      kind: "seller_tools",
      target: "delegation",
      targetId: id,
      title: "QA",
      body: "QA",
    }),
    created_at: new Date(),
    read_at: null,
  } as never);
  assert.equal(
    n.workspacePath,
    "/seller?section=helper&incoming=1&invite=" + id,
  );
  const invalid = notice({
    id,
    body: JSON.stringify({
      kind: "seller_tools",
      target: "https://evil.test",
      targetId: id,
    }),
    created_at: new Date(),
    read_at: null,
  } as never);
  assert.equal(invalid.workspacePath, undefined);
});
