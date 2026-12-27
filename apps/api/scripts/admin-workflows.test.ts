import test from "node:test";
import assert from "node:assert/strict";
import {
  adminScreens,
  caseSpecs,
  emptyTrial,
  simulate,
  labScreens,
  type TrialEvent,
  type TrialState,
} from "@enab/shared/admin";
import { workflowTables } from "../src/admin/workflow-tables";
function run(s: TrialState, ...events: TrialEvent[]) {
  return events.reduce(simulate, s);
}
const live = simulate(emptyTrial(), {
  type: "start",
  tag: "pwd",
  donations: true,
});
const lot = run(
  live,
  { type: "lot", name: "Test", opening: 100, step: 10, minutes: 10 },
  { type: "control", action: "open" },
  { type: "bid", actor: "A", amount: 100 },
);
const closed = run(
  lot,
  { type: "bid", actor: "B", amount: 110 },
  { type: "advance", minutes: 10 },
);
const paid = run(
  closed,
  { type: "pay", actor: "B" },
  { type: "callback", source: "auction", amount: 110, key: "paid" },
);
test("33 new screens have matching read permissions and every manifest entry has an adapter", () => {
  assert.equal(adminScreens.length, 150);
  assert.equal(adminScreens.filter((s) => s.adapter === "planned").length, 0);
  assert.equal(Object.keys(caseSpecs).length, 19);
  assert.equal(Object.keys(workflowTables).length, 24);
  for (const [id, t] of Object.entries(workflowTables)) {
    const s = adminScreens.find((s) => s.id === id);
    assert.equal(s?.adapter, "table", id);
    assert.equal(s.permission, t.permission, id);
  }
  assert.deepEqual(
    adminScreens
      .filter((s) => s.adapter === "lab")
      .map((s) => s.id)
      .sort(),
    [...labScreens].sort(),
  );
  assert.deepEqual(
    adminScreens.filter((s) => s.adapter === "preview").map((s) => s.id),
    ["channel-preview"],
  );
});
test("Bid steps, pause, expiry and eligibility are enforced", () => {
  assert.throws(() => simulate(lot, { type: "bid", actor: "B", amount: 109 }));
  const paused = simulate(lot, { type: "control", action: "pause" });
  assert.throws(() =>
    simulate(paused, { type: "bid", actor: "B", amount: 200 }),
  );
  assert.equal(
    simulate(paused, { type: "control", action: "resume" }).lot?.status,
    "open",
  );
  assert.equal(closed.order?.winner, "B");
  assert.throws(() => simulate(closed, { type: "pay", actor: "A" }));
  const late = run(
    closed,
    { type: "pay", actor: "B" },
    { type: "advance", minutes: 30 },
    { type: "callback", source: "auction", key: "late", amount: 110 },
  );
  assert.equal(late.order?.status, "expired");
  assert.equal(late.auction?.status, "exception");
  assert.equal(lot.bids.length, 1);
});
test("Successful delivery requires matching payment and independent dispute resolution", () => {
  const shipping = simulate(paid, { type: "ship", tracking: "Test" });
  const dispute = simulate(shipping, {
    type: "complain",
    actor: "B",
    reason: "late",
  });
  assert.throws(() => simulate(dispute, { type: "receive", actor: "B" }));
  const refunded = simulate(dispute, {
    type: "refund",
    source: "auction",
    reason: "lost",
  });
  assert.equal(refunded.order?.status, "refunded");
  const delivered = run(
    dispute,
    { type: "order", action: "resolve", reason: "found" },
    { type: "receive", actor: "B" },
  );
  const complete = {
    type: "order",
    action: "complete",
    reason: "done",
  } as const;
  assert.throws(() => simulate(delivered, complete));
  assert.equal(
    run(delivered, { type: "match", source: "auction" }, complete).order
      ?.status,
    "completed",
  );
});
test("Duplicate and mismatched callbacks cannot authorize payout; refunds and payouts are exclusive", () => {
  const mismatch = run(
    live,
    { type: "donate", actor: "A", amount: 50 },
    { type: "callback", source: "donate", key: "1", amount: 51 },
  );
  assert.equal(mismatch.donate?.status, "exception");
  assert.throws(() =>
    simulate(mismatch, {
      type: "callback",
      source: "donate",
      key: "1",
      amount: 50,
    }),
  );
  const matched = run(
    mismatch,
    { type: "callback", source: "donate", key: "2", amount: 50 },
    { type: "match", source: "donate" },
  );
  const approve = { type: "payout", approved: true, verified: true } as const;
  const refund = {
    type: "refund",
    source: "donate",
    reason: "return",
  } as const;
  assert.throws(() => simulate(mismatch, approve));
  assert.throws(() => run(matched, refund, approve));
  assert.throws(() => run(matched, approve, refund));
  assert.throws(() =>
    run(
      matched,
      approve,
      { type: "control", action: "revoke" },
      { type: "record", receipt: "Test" },
    ),
  );
  assert.equal(
    run(matched, approve, { type: "record", receipt: "Test" }).payout,
    "paid",
  );
});
test("Chat moderation and revoking host stop new activity without mutating prior states", () => {
  const hide = { type: "moderate", index: 0, reason: "review" } as const;
  const hidden = run(lot, { type: "chat", actor: "A", body: "Test" }, hide);
  assert.equal(hidden.chat[0].hidden, true);
  const stopped = run(hidden, hide, { type: "control", action: "revoke" });
  assert.equal(stopped.chat[0].hidden, false);
  assert.equal(stopped.lot?.status, "cancelled");
  assert.throws(() =>
    simulate(stopped, { type: "donate", actor: "B", amount: 1 }),
  );
  assert.deepEqual(simulate(stopped, { type: "reset" }), emptyTrial());
});
