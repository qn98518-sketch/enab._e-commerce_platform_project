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
