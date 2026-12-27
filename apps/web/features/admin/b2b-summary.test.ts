import test from "node:test";
import assert from "node:assert/strict";
import { assessmentSummary } from "./b2b-summary";

test("B2B gate results distinguish unassessed gates and keep evidence out of exports", () => {
  const gates = {
    capacity: {
      result: "needs_info",
      evidence: "Bảng kê",
      reviewedBy: "private",
    },
    identity: { result: "pass" },
    performance: { result: "fail" },
  };
  const summary = assessmentSummary("gates", gates)!;
  assert.match(summary, /Cam kết – Chưa đánh giá/);
  assert.match(summary, /Định danh – Đạt/);
  assert.match(summary, /Hiệu suất – Không đạt/);
  assert.match(summary, /Năng lực – Cần bổ sung/);
  assert.doesNotMatch(summary, /Bảng kê|private/);
  const detailed = assessmentSummary("gates", gates, true)!;
  assert.match(detailed, /Bảng kê/);
  assert.doesNotMatch(detailed, /private/);
});
test("B2B supply summary only lists approved numeric fields", () => {
  const supply = {
    moq: 2,
    maxLot: 9,
    capacity: 50,
    leadDays: 3,
    requestKey: "private",
  };
  const text = assessmentSummary("data", supply)!;
  assert.match(text, /Công suất – 50/);
  assert.match(text, /Lô tối đa – 9/);
  assert.doesNotMatch(text, /private/);
});
