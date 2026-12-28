// BA review: hide the whole shortcut strip. Keep the relationships and
// permission checks for the separate record-level navigation.
export const showRelatedScreens = false;

type Rules = {
  revision: number;
  attributes: { key: string; label: string; required: boolean }[];
  origin_evidence_required: boolean;
};

export function validRules(value: unknown): value is Rules {
  if (!value || typeof value !== "object") return false;
  const rules = value as Partial<Rules>;
  return (
    Number.isSafeInteger(rules.revision) &&
    Number(rules.revision) >= 0 &&
    typeof rules.origin_evidence_required === "boolean" &&
    Array.isArray(rules.attributes) &&
    rules.attributes.every(
      (a) =>
        a &&
        typeof a.key === "string" &&
        typeof a.label === "string" &&
        a.label.trim() &&
        typeof a.required === "boolean",
    )
  );
}

export function categorySummary(value: unknown, detailed = false): string {
  if (value == null || value === "") return "Chưa có dữ liệu";
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return "Cấu hình không hợp lệ";
    }
  }
  if (!validRules(value)) return "Cấu hình không hợp lệ";
  const { attributes, origin_evidence_required, revision } = value;
  const names = attributes.map(
    (a) => a.label + (detailed && a.required ? " (bắt buộc)" : ""),
  );
  const summary = detailed
    ? names.join(", ")
    : names.slice(0, 3).join(", ") +
      (names.length > 3
        ? " và " + (names.length - 3) + " thuộc tính khác"
        : "");
  return [
    summary || "Chưa thiết lập thuộc tính",
    (origin_evidence_required ? "Yêu cầu" : "Không yêu cầu") +
      " minh chứng xuất xứ",
    ...(detailed ? ["Phiên bản " + revision] : []),
  ].join(" · ");
}

const vietnamTime = new Intl.DateTimeFormat("vi-VN", {
  timeZone: "Asia/Ho_Chi_Minh",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
export function adminTime(value: string) {
  const dateOnly = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (dateOnly) return dateOnly.slice(1).reverse().join("/");
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? vietnamTime.format(date) : "—";
}

// Admin schedules are entered as Vietnam wall time, regardless of device timezone.
export function adminDateInput(value?: string | null) {
  if (!value) return "";
  const time = Date.parse(value);
  return Number.isFinite(time)
    ? new Date(time + 7 * 60 * 60 * 1000).toISOString().slice(0, 16)
    : "";
}
export function adminInstant(value: string) {
  return new Date(value + "+07:00").toISOString();
}

// PostgreSQL can return amounts as numeric strings beyond JavaScript's safe integer range.
export function decimalAmount(value: unknown) {
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(String(value));
  if (!match) return "—";
  const [, sign, whole, fraction] = match;
  return (
    sign +
    BigInt(whole).toLocaleString("vi-VN") +
    (fraction ? "," + fraction : "")
  );
}
