import { businessNeedOptions } from "@enab/shared/workspace";
import { auditAction } from "./auditLabels";
export type GrantEvent = {
  id: string;
  kind: string;
  actor_id: string;
  created_at: string;
  details: unknown;
};
type GrantActors = { ownerId: string; helperId: string | null };
type Change = { field: string; before: string; after: string };

const fields = new Map(
  Object.entries({
    name: "Tên sản phẩm",
    description: "Mô tả sản phẩm",
    sku: "Mã SKU",
    alt: "Mô tả ảnh",
    origin: "Nguồn gốc",
    unit: "Đơn vị",
    variant: "Phân loại",
    category: "Danh mục",
    price: "Giá bán",
    stock: "Tồn kho",
    madeToOrderCapacity: "Công suất đặt làm",
    businessNeeds: "Nhu cầu doanh nghiệp",
    attributes: "Thuộc tính",
    image: "Ảnh sản phẩm",
    gallery: "Thư viện ảnh",
    variants: "Biến thể",
  }),
);
const missing = "Chưa có";
function object(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
function detailsOf(raw: unknown) {
  if (typeof raw !== "string") return object(raw);
  try {
    return object(JSON.parse(raw));
  } catch {
    return {};
  }
}
function amount(value: unknown) {
  return typeof value === "number" && Number.isSafeInteger(value) && value > 0
    ? value
    : undefined;
}
function text(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : missing;
}
function format(key: string, v: unknown) {
  if (v == null || v === "") return missing;
  if (key === "image") return "Đã có ảnh";
  if (key === "businessNeeds" && Array.isArray(v))
    return (
      businessNeedOptions
        .filter((o) => v.includes(o.key))
        .map((o) => o.title)
        .join(", ") || missing
    );
  if (key === "gallery" && Array.isArray(v)) return v.length + " ảnh";
  if (key === "variants" && Array.isArray(v)) {
    return (
      v
        .map((entry) => {
          const item = object(entry);
          return [
            text(item.sku),
            text(item.variant),
            typeof item.price === "number" ? formatPrice(item.price) : "",
            typeof item.stock === "number" ? "Tồn " + item.stock : "",
          ]
            .filter(Boolean)
            .join(" · ");
        })
        .join("\n") || missing
    );
  }
  if (typeof v === "number")
    return key === "price" ? formatPrice(v) : v.toLocaleString("vi-VN");
  return text(v);
}
const formatPrice = (v: number) => v.toLocaleString("vi-VN") + " ₫";
function changesOf(raw: unknown) {
  const changes: Change[] = [];
  for (const [key, pair] of Object.entries(object(raw))) {
    const label = fields.get(key);
    if (!label) continue;
    const { before, after } = object(pair);
    if (before === undefined && after === undefined) continue;
    if (key === "attributes") {
      const old = object(before),
        next = object(after);
      for (const attr of new Set([...Object.keys(old), ...Object.keys(next)])) {
        if (old[attr] === next[attr]) continue;
        changes.push({
          field: label + " · " + attr.replace(/[_-]+/g, " "),
          before: text(old[attr]),
          after: text(next[attr]),
        });
      }
      continue;
    }
    const left = format(key, before),
      right = format(key, after);
    changes.push({
      field: label,
      before: left,
      after: left === right ? "Đã cập nhật" : right,
    });
  }
  return changes;
}
export function describeGrantEvent(event: GrantEvent, grant: GrantActors) {
  const data = detailsOf(event.details);
  const actor =
    event.actor_id === grant.ownerId
      ? "Chủ gian hàng"
      : grant.helperId && event.actor_id === grant.helperId
        ? "Người hỗ trợ"
        : "Người thực hiện khác";
  const info: string[] = [];
  const days = amount(data.days),
    revision = amount(data.revision);
  const saved = event.kind === "workspace.delegation.saved";
  if (event.kind === "workspace.delegation.invited") {
    if (data.permission === "edit") info.push("Xem và chỉnh sửa");
    if (data.permission === "view") info.push("Chỉ xem");
  }
  if (
    days &&
    ["workspace.delegation.invited", "workspace.delegation.accepted"].includes(
      event.kind,
    )
  )
    info.push("Thời hạn " + days + " ngày");
  if (saved && revision) info.push("Phiên bản " + revision);
  if (
    event.kind === "workspace.delegation.revoked" &&
    typeof data.reason === "string" &&
    data.reason.trim()
  )
    info.push("Lý do thu hồi · " + data.reason.trim());
  if (
    event.kind === "workspace.delegation.owner-reviewed" &&
    amount(data.assistanceRevision)
  )
    info.push("Phiên bản hỗ trợ " + data.assistanceRevision);
  return {
    actor,
    title: auditAction(event.kind),
    info: info.join(" · "),
    changes: saved ? changesOf(data.changes) : [],
  };
}
