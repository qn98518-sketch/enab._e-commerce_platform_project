import { auditAction, auditEntity } from "../workspace/auditLabels";

export const sellerTabs = {
  inventory: {
    stock: "Tồn kho",
    capacity: "Công suất & kế hoạch",
    check: "Kiểm tra năng lực",
    history: "Lịch sử tồn kho",
    plans: "Lịch cung ứng",
    allocation: "Phân bổ công suất theo kỳ",
  },
  orders: {
    list: "Đơn hàng B2C",
    b2b: "Đơn hàng B2B",
    events: "Lịch sử xử lý",
    exceptions: "Giao thất bại / hoàn hàng",
    production: "Sản xuất B2B",
    acceptance: "Nghiệm thu B2B",
  },
  shipping: {
    shipments: "Vận đơn",
    pickup: "Yêu cầu lấy hàng",
    packing: "Đóng gói",
    tracking: "Theo dõi vận chuyển",
    packages: "Từng kiện & sự kiện",
  },
  customers: {
    inbox: "Tin nhắn",
    returns: "Đổi trả & hoàn tiền",
    reviews: "Đánh giá",
    disputes: "Khiếu nại",
    refunds: "Theo dõi hoàn tiền",
    alerts: "Thông báo",
    templates: "Mẫu trả lời",
  },
  finance: {
    overview: "Tổng quan",
    settlement: "Đối soát",
    payouts: "Chi trả",
    bank: "Tài khoản nhận tiền",
    expenses: "Chi phí & lợi nhuận",
    revenue: "Chi tiết doanh thu",
    fees: "Phí & khấu trừ",
    reconcile: "Chênh lệch đối soát",
  },
  claims: {
    center: "Trung tâm xác minh",
    evidence: "Hồ sơ minh chứng",
    consent: "Đồng thuận & tái xác minh",
    renew: "Tái xác minh / Kháng nghị",
  },
  growth: {
    stats: "Thống kê",
    promotions: "Khuyến mại",
    productStats: "Thống kê sản phẩm",
  },
  business: {
    eligibility: "Điều kiện tham gia",
    application: "Hồ sơ & cam kết",
    grants: "Quyền cung ứng",
    offers: "B2B Offer",
    rfq: "Yêu cầu báo giá",
    performance: "Hiệu suất & vi phạm",
    invitations: "Lời mời & đánh giá",
    review: "Tiến độ thẩm định",
    pilot: "Pilot / Active",
    quotes: "Báo giá & thương lượng",
    governance: "Cảnh báo / khắc phục",
    commitments: "Cam kết & hiệu lực",
    qualification: "4 Gate thẩm định",
    recovery: "Khôi phục & xét lại",
    handoff: "Đồng bộ Business",
  },
  support: {
    access: "Trợ năng",
    tickets: "Phiếu hỗ trợ",
    supporters: "Người hỗ trợ",
    audit: "Nhật ký",
    guides: "Hướng dẫn & giao tiếp",
    permissions: "Phạm vi tác vụ",
    learning: "Hướng dẫn trực quan",
  },
  settings: {
    account: "Tài khoản",
    language: "Ngôn ngữ",
    notification: "Thông báo",
    demo: "Trạng thái trải nghiệm",
    role: "Vai trò",
    states: "Trạng thái UI",
    reviewlab: "Reviewer & vận hành",
  },
  onboarding: {
    flow: "Quy trình đăng ký",
    status: "Theo dõi hồ sơ",
    entry: "Bắt đầu từ Marketplace",
    documents: "Hồ sơ & giấy tờ",
    decisions: "Lịch sử xét duyệt",
    checklist: "Hồ sơ cần bổ sung",
    appeals: "Kháng nghị & lần nộp",
  },
  service: {
    returns: "Đổi trả & hoàn tiền",
    disputes: "Khiếu nại",
    refunds: "Theo dõi hoàn tiền",
    alerts: "Thông báo",
  },
  helper: {
    manage: "Quản lý ủy quyền",
    supporters: "Người hỗ trợ",
    audit: "Nhật ký",
    permissions: "Phạm vi tác vụ",
  },
} as const;
export type OperationsSection = keyof typeof sellerTabs;
export function selectedPanel(
  section: OperationsSection,
  params: URLSearchParams,
) {
  const requested = params.get("panel");
  const tabs = sellerTabs[section];
  if (requested && Object.hasOwn(tabs, requested)) return requested;
  if (section === "finance" && params.get("filter") === "disputed")
    return "reconcile";
  if (section === "shipping" && params.get("order")) return "packing";
  return Object.keys(tabs)[0];
}
const fields: Record<string, string> = {
  code: "SKU",
  title: "Tên",
  stock: "Tồn thực",
  held: "Đang giữ",
  available: "Khả dụng",
  capacity: "Công suất",
  capacity_period_days: "Số ngày/kỳ",
  lead_days: "Chuẩn bị (ngày)",
  committed: "Đã dùng / cam kết",
  remaining: "Còn lại",
  time: "Thời gian",
  action: "Thao tác",
  stock_delta: "Thay đổi tồn",
  held_delta: "Thay đổi giữ",
  balance: "Tồn sau",
  order_no: "Đơn hàng",
  reason: "Lý do",
  status: "Trạng thái",
  shipping: "Giao hàng",
  failure_reason: "Lỗi giao hàng",
  cancel_reason: "Lý do hủy",
  updated_at: "Cập nhật",
  reference: "Mã đơn B2B",
  quantity: "Số lượng",
  delivery_at: "Hạn giao",
  total: "Tổng tiền",
  created_at: "Ngày tạo",
  tracking_no: "Vận đơn",
  carrier: "Đơn vị vận chuyển",
  pickup_at: "Lịch lấy",
  estimated_at: "Dự kiến giao",
  handed_over_at: "Bàn giao",
  delivered_at: "Đã giao",
  parcel: "Mã kiện",
  unread: "Chưa đọc",
  amount: "Số tiền",
  settled_at: "Hoàn tiền lúc",
  starts_on: "Từ ngày",
  ends_on: "Đến trước",
  paid_at: "Ngày chi",
  kind: "Loại",
  period: "Kỳ đối soát",
  orders: "Số đơn",
  capability: "Năng lực",
  policy: "Chính sách",
  policy_status: "Trạng thái chính sách",
  expires_at: "Hết hạn",
  skus: "Phạm vi SKU",
  revision: "Lần sửa",
  identity: "Danh tính",
  performance: "Hiệu suất",
  capacity_gate: "Năng lực",
  commitment: "Cam kết",
  moq: "Lô tối thiểu",
  max_lot: "Lô tối đa",
  price: "Đơn giá",
  deadline: "Hạn báo giá",
  version: "Phiên bản",
  unit_price: "Đơn giá",
  shipping_fee: "Phí giao",
  completed: "Hoàn tất",
  disputed: "Tranh chấp",
  cancelled: "Đã hủy",
  entity_type: "Đối tượng",
  result: "Kết quả",
  permission: "Tác vụ",
  allowed: "Được phép",
  can_edit: "Được sửa",
  invited_at: "Ngày mời",
  revoked_at: "Đã thu hồi",
  sku: "Mã SKU",
  channel: "Kênh",
  topic: "Chủ đề",
  enabled: "Đã bật",
};
const terms: Record<string, string> = {
  pending: "Chờ xác nhận",
  confirmed: "Đã xác nhận",
  processing: "Đang xử lý",
  shipping: "Đang giao",
  failed_delivery: "Giao thất bại",
  delivered: "Đã giao",
  completed: "Hoàn tất",
  cancelled: "Đã hủy",
  opening: "Đầu kỳ",
  receipt: "Nhập kho",
  hold: "Giữ hàng",
  release: "Giải phóng",
  ship: "Xuất hàng",
  return: "Trả hàng",
  adjust: "Điều chỉnh",
  created: "Đã tạo",
  packed: "Đã đóng gói",
  failed: "Thất bại",
  returned: "Đã hoàn",
  unpaid: "Chờ thanh toán",
  producing: "Đang sản xuất",
  handed_over: "Đã bàn giao",
  disputed: "Tranh chấp",
  submitted: "Chờ duyệt",
  approved: "Đã duyệt",
  rejected: "Từ chối",
  needs_info: "Cần bổ sung",
  active: "Đang hoạt động",
  pilot: "Thử nghiệm",
  restricted: "Hạn chế",
  suspended: "Tạm dừng",
  revoked: "Đã thu hồi",
  pass: "Đạt",
  fail: "Chưa đạt",
  sale: "Bán hàng",
  fee: "Phí",
  refund: "Hoàn tiền",
  adjustment: "Điều chỉnh",
  paid: "Đã chi",
  ok: "Thành công",
  sent: "Đã gửi",
  accepted: "Đã chấp nhận",
  revision_requested: "Cần điều chỉnh",
  superseded: "Đã thay thế",
  expired: "Hết hạn",
  hidden: "Đã ẩn",
  success: "Thành công",
  succeeded: "Thành công",
  "stock.manage": "Quản lý tồn kho",
  "listing.submit": "Gửi duyệt sản phẩm",
  "shop.edit": "Chỉnh sửa gian hàng",
  "catalog.edit": "Sửa sản phẩm",
  "order.fulfill": "Xử lý đơn hàng",
  "return.respond": "Phản hồi đổi trả",
  "inbox.reply": "Trả lời khách hàng",
  "finance.read": "Xem tài chính",
  "expense.manage": "Quản lý chi phí",
  "voucher.shop": "Quản lý mã ưu đãi",
};
export const column = (key: string) => fields[key] || key;
export type Row = Record<string, string | number | boolean | string[] | null>;
export function cell(
  key: string,
  value: Row[string],
  translate: (s: string) => string = (s) => s,
) {
  if (value == null || value === "") return "—";
  if (typeof value === "boolean") return translate(value ? "Có" : "Không");
  if (Array.isArray(value)) return value.join(", ");
  const v = String(value);
  if (key === "entity_type") return auditEntity(v);
  if (key === "action" && v.includes(".")) return auditAction(v);
  if (key === "order_no") return "EN-" + v;
  if (["total", "price", "amount", "unit_price", "shipping_fee"].includes(key))
    return BigInt(v).toLocaleString("vi-VN") + " ₫";
  if (
    key === "time" ||
    key.endsWith("_at") ||
    key.endsWith("_on") ||
    key === "deadline"
  )
    return key.endsWith("_on")
      ? new Date(v).toLocaleDateString("vi-VN")
      : new Date(v).toLocaleString("vi-VN", {
          dateStyle: "short",
          timeStyle: "short",
        });
  if (
    [
      "status",
      "kind",
      "result",
      "permission",
      "action",
      "shipping",
      "identity",
      "performance",
      "capacity_gate",
      "commitment",
      "policy_status",
    ].includes(key) &&
    Object.hasOwn(terms, v)
  )
    return translate(terms[v]);
  return v;
}
export function capacityLeft(row: Row) {
  return row.capacity == null || !row.capacity_period_days
    ? null
    : Math.max(0, Number(row.capacity) - Number(row.committed));
}
