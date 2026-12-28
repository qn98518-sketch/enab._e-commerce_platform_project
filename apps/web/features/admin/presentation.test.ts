import test from "node:test";
import assert from "node:assert/strict";
import { categorySummary, validRules } from "./presentation";

const base = { revision: 1, attributes: [], origin_evidence_required: false };
test("Empty attributes and false are distinct from missing or invalid rules", () => {
  assert.equal(
    categorySummary(base),
    "Chưa thiết lập thuộc tính · Không yêu cầu minh chứng xuất xứ",
  );
  assert.equal(categorySummary(JSON.stringify(base)), categorySummary(base));
  assert.equal(categorySummary(null), "Chưa có dữ liệu");
  for (const bad of [
    "{",
    {},
    { ...base, attributes: [null] },
    { ...base, origin_evidence_required: "false" },
  ]) {
    assert.equal(categorySummary(bad), "Cấu hình không hợp lệ");
    assert.equal(validRules(bad), false);
  }
});
test("Details show required labels and revision without exposing unrelated metadata", () => {
  const value = {
    ...base,
    origin_evidence_required: true,
    privateNote: "internal",
    attributes: [{ key: "color", label: "Màu", required: true }],
  };
  assert.equal(
    categorySummary(value, true),
    "Màu (bắt buộc) · Yêu cầu minh chứng xuất xứ · Phiên bản 1",
  );
  assert.equal(categorySummary(value), "Màu · Yêu cầu minh chứng xuất xứ");
});

import { sellerChanges } from "./seller-changes";
test("Seller history isolates the application and uses the latest prior snapshot", () => {
  const diff = sellerChanges("A", 5, { name: "New", privateId: "no" }, [
    {
      details: {
        previous: { id: "B", revision: 4, details: { name: "Other" } },
      },
    },
    {
      details: { previous: { id: "A", revision: 3, details: { name: "Old" } } },
    },
    {
      details: {
        previous: { id: "A", revision: 1, details: { name: "First" } },
      },
    },
    { details: { revision: 5, evidenceIds: ["a", "b"] } },
    { details: { revision: 2, evidenceIds: ["b", "c"] } },
  ]);
  assert.equal(diff.previous, 3);
  assert.deepEqual(diff.changes, [
    { label: "Tên chủ thể", before: "Old", after: "New" },
  ]);
  assert.deepEqual(diff.evidence, { added: 1, removed: 1 });
});

import { adminDateInput, adminInstant, adminTime } from "./presentation";
test("Vietnam scheduling round trips across a UTC date boundary", () => {
  const instant = "2026-12-31T18:05:00.000Z";
  assert.equal(adminDateInput(instant), "2027-01-01T01:05");
  assert.equal(adminInstant(adminDateInput(instant)), instant);
  assert.equal(adminDateInput(null), "");
});
test("Shipping deadlines use Vietnam time without shifting date-only deadlines", () => {
  const date = adminTime("2026-12-31T18:05:00Z");
  assert.match(date, /01:05/);
  assert.match(date, /01[\/]01[\/]2027/);
  assert.equal(adminTime("2026-12-31"), "31/12/2026");
  assert.equal(adminTime("invalid"), "—");
});

import { decimalAmount } from "./presentation";
test("Finance keeps exact PostgreSQL amounts and never rounds to binary floats", () => {
  assert.equal(
    decimalAmount("9007199254740993.05"),
    "9.007.199.254.740.993,05",
  );
  assert.equal(decimalAmount("-12.50"), "-12,50");
  assert.equal(decimalAmount(0), "0");
  assert.equal(decimalAmount(null), "—");
});
