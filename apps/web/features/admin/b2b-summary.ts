const gates = {
  performance: "Hiệu suất",
  identity: "Định danh",
  capacity: "Năng lực",
  commitment: "Cam kết",
};
const capacity = {
  moq: "Số lượng tối thiểu",
  maxLot: "Lô tối đa",
  capacity: "Công suất",
  leadDays: "Thời gian chuẩn bị (ngày)",
};

// Do not serialize the entire assessment: it contains actor IDs and request keys.
export function assessmentSummary(key: string, value: unknown, detail = false) {
  if (key !== "gates" && key !== "data") return undefined;
  if (!value || typeof value !== "object" || Array.isArray(value))
    return undefined;
  const record = value as Record<string, unknown>;
  if (key === "gates") {
    return Object.entries(gates)
      .map(([code, label]) => {
        const gate = record[code] as {
          result?: unknown;
          evidence?: unknown;
        } | null;
        const state =
          gate?.result === "pass"
            ? "Đạt"
            : gate?.result === "fail"
              ? "Không đạt"
              : gate?.result === "needs_info"
                ? "Cần bổ sung"
                : "Chưa đánh giá";
        const note =
          detail && typeof gate?.evidence === "string"
            ? " (" + gate.evidence + ")"
            : "";
        return label + " – " + state + note;
      })
      .join(" · ");
  }
  const parts = Object.entries(capacity).map(([field, label]) => {
    const n = record[field];
    return (
      label +
      " – " +
      (typeof n === "number" && Number.isSafeInteger(n) && n > 0
        ? n.toLocaleString("vi-VN")
        : "—")
    );
  });
  if (detail && typeof record.evidence === "string")
    parts.push("Minh chứng – " + record.evidence);
  return parts.join(" · ");
}
