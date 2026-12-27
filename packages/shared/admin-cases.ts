// Shared metadata controls the forms. The API repeats every validation and owns transitions.
import { z } from "zod";
export type IntakeField = [
  key: string,
  label: string,
  kind?:
    "id" | "text" | "date" | "time" | "number" | "long" | "consent" | string[],
];
export type CaseSpec = {
  domain: string;
  source: "staff" | "member";
  fields: IntakeField[];
  initial: string;
  steps: Record<string, Record<string, string>>;
  note?: string;
};
const service: IntakeField = ["service", "Dịch vụ", ["Đóng gói", "Lấy hàng"]];
const region: IntakeField = ["region", "Tỉnh / thành phục vụ"];
const shop: IntakeField = ["shopId", "Gian hàng", "id"];
const expiry: IntakeField = ["expiresAt", "Hết hiệu lực", "time"];
const product: IntakeField = ["productId", "Sản phẩm", "id"];
const active = {
  draft: { activate: "active" },
  active: { lock: "locked" },
  locked: { activate: "active" },
};
const publish = {
  draft: { publish: "published" },
  published: { hide: "hidden" },
  hidden: { publish: "published" },
};
const resolve = {
  submitted: { assign: "assigned" },
  assigned: { resolve: "resolved", reject: "rejected" },
};
const setup = (
  domain: string,
  fields: IntakeField[],
  steps: CaseSpec["steps"] = active,
  note?: string,
): CaseSpec => ({
  domain,
  fields,
  source: "staff",
  initial: "draft",
  steps,
  note,
});
const request = (
  domain: string,
  fields: IntakeField[],
  steps: CaseSpec["steps"] = resolve,
): CaseSpec => ({
  domain,
  fields,
  source: "member",
  initial: "submitted",
  steps,
});
const proposal =
  "Cấu hình quản trị nội bộ. Kích hoạt không thay đổi dịch vụ hoặc bí mật vận hành.";
const period: IntakeField[] = [
  ["from", "Từ ngày", "date"],
  ["to", "Đến hết ngày", "date"],
  ["method", "Phương pháp và phạm vi", "long"],
];
export const caseSpecs: Record<string, CaseSpec> = {
  violations: request(
    "catalog",
    [
      product,
      ["type", "Vấn đề", ["Sai mô tả", "Hàng cấm", "An toàn", "Khác"]],
      ["evidence", "Minh chứng", "long"],
    ],
    {
      submitted: { assign: "assigned" },
      assigned: { revoke: "recalled", resolve: "resolved" },
    },
  ),
  carriers: setup(
    "orders",
    [
      region,
      service,
      ["sla", "Thời hạn xử lý (giờ)", "number"],
      ["tracking", "Hướng dẫn tra cứu"],
    ],
    active,
    "Danh bạ đối tác để điều phối thủ công. Không gửi vận đơn tới nhà vận chuyển.",
  ),
  fees: setup(
    "finance",
    [
      ["channel", "Kênh", ["Marketplace", "B2B", "Donate", "Đấu giá"]],
      ["terms", "Mức phí, điều kiện và bên nhận", "long"],
      ["effective", "Hiệu lực từ", "date"],
      ["policy", "Mã quyết định đã phê duyệt"],
    ],
    publish,
    "Công bố nội bộ cần người duyệt khác người lập. Không tự khấu trừ tiền.",
  ),
  physical: request(
    "support",
    [
      shop,
      service,
      region,
      ["address", "Địa chỉ thực hiện"],
      ["appointment", "Lịch đề xuất", "time"],
    ],
    {
      submitted: {
        assign: "assigned",
        reject: "rejected",
        cancel: "cancelled",
      },
      assigned: { appointment: "scheduled", cancel: "cancelled" },
      scheduled: { accept: "confirmed", cancel: "cancelled" },
      confirmed: { work: "processing", cancel: "cancelled" },
      processing: { resolve: "resolved" },
    },
  ),
  "support-teams": setup("support", [
    service,
    region,
    ["contact", "Đầu mối nội bộ"],
  ]),
  "course-categories": setup("academy", [
    ["level", "Trình độ", ["Cơ bản", "Trung cấp", "Nâng cao", "Mọi trình độ"]],
    ["skills", "Kỹ năng và lộ trình"],
    ["position", "Thứ tự", "number"],
  ]),
  "impact-report": setup(
    "impact",
    period,
    publish,
    "Chỉ tổng hợp hồ sơ có đồng thuận còn hiệu lực. Không suy diễn thông tin sức khỏe.",
  ),
  "ops-report": setup(
    "impact",
    period,
    publish,
    "Đơn, SLA hỗ trợ và hàng đợi được tổng hợp theo khoảng ngày Việt Nam.",
  ),
  notifications: setup(
    "system",
    [
      ["channel", "Kênh", ["Nội bộ", "Email", "SMS"]],
      ["audience", "Đối tượng"],
      ["body", "Nội dung mẫu", "long"],
    ],
    active,
    "Mẫu nội bộ để kiểm duyệt. Không gửi ra ngoài.",
  ),
  integrations: setup(
    "system",
    [
      [
        "service",
        "Dịch vụ",
        ["Thanh toán", "Vận chuyển", "OTP", "Email", "Video", "Lưu trữ", "AI"],
      ],
      ["environment", "Môi trường", ["Thử nghiệm", "Vận hành"]],
      ["receipt", "Kết quả kiểm tra, không nhập khóa"],
    ],
    active,
    proposal,
  ),
  privacy: request("system", [
    [
      "type",
      "Loại yêu cầu",
      ["Truy xuất", "Chỉnh sửa", "Xóa", "Hạn chế xử lý"],
    ],
    ["details", "Phạm vi yêu cầu, không nhập mật khẩu", "long"],
  ]),
  backup: {
    ...setup(
      "system",
      [
        ["type", "Tác vụ", ["Sao lưu", "Kiểm tra toàn vẹn", "Thử khôi phục"]],
        ["reference", "Mã phiên / biên bản"],
      ],
      resolve,
      "Ghi nhận và đối chiếu biên bản. Không thực thi khôi phục hoặc xóa dữ liệu.",
    ),
    initial: "submitted",
  },
  security: setup(
    "system",
    [
      [
        "scope",
        "Phạm vi",
        ["Phiên", "Mật khẩu", "Xác thực hai bước", "Giới hạn", "Cảnh báo"],
      ],
      ["proposal", "Đề xuất và căn cứ", "long"],
    ],
    { draft: { publish: "active" } },
    proposal,
  ),
  "ai-photo": {
    ...setup(
      "catalog",
      [product, ["criteria", "Tiêu chí rà soát"]],
      {
        submitted: { retry: "checked", resolve: "resolved" },
        checked: { retry: "checked", resolve: "resolved" },
      },
      "Kiểm tra thuộc tính ảnh đã lưu và ghi nhận đánh giá thủ công, không gọi AI hoặc phát sinh phí.",
    ),
    initial: "submitted",
  },
  "b2b-invitations": {
    ...setup("b2b", [shop, expiry, ["basis", "Căn cứ xét năng lực", "long"]], {
      sent: { accept: "accepted", decline: "declined", expire: "expired" },
    }),
    initial: "sent",
  },
  "b2b-commitments": request(
    "b2b",
    [
      ["assessmentId", "Hồ sơ năng lực", "id"],
      ["version", "Phiên bản cam kết"],
      ["signature", "Mã chứng từ chữ ký và tư cách ký"],
      expiry,
      ["agreement", "Tôi có thẩm quyền ký cam kết này", "consent"],
    ],
    {
      submitted: {
        approve: "approved",
        supplement: "needs_info",
        reject: "rejected",
      },
      needs_info: { resubmit: "submitted" },
      approved: { revoke: "revoked" },
    },
  ),
  guidance: setup(
    "support",
    [
      ["task", "Tác vụ"],
      ["format", "Định dạng", ["Văn bản", "Phụ đề", "Ký hiệu"]],
      ["body", "Nội dung hướng dẫn", "long"],
    ],
    {
      draft: { submit: "submitted" },
      submitted: {
        approve: "approved",
        supplement: "needs_info",
        reject: "rejected",
      },
      needs_info: { resubmit: "submitted" },
      approved: { publish: "published" },
      published: { hide: "hidden" },
      hidden: { submit: "submitted" },
    },
  ),
  beneficiaries: request(
    "impact",
    [
      ["claimId", "Xác minh của gian hàng", "id"],
      ["version", "Phiên bản đồng thuận"],
      expiry,
      [
        "agreement",
        "Tôi đồng ý cho tổng hợp trong báo cáo tác động",
        "consent",
      ],
    ],
    {
      submitted: {
        approve: "approved",
        supplement: "needs_info",
        reject: "rejected",
        withdraw: "withdrawn",
      },
      approved: { withdraw: "withdrawn" },
      needs_info: { resubmit: "submitted", withdraw: "withdrawn" },
    },
  ),
  "b2b-review-cases": request("b2b", [
    ["grantId", "Quyền cung ứng", "id"],
    ["type", "Đề nghị", ["Tái đánh giá", "Kháng nghị", "Tự nguyện dừng"]],
    ["evidence", "Căn cứ và minh chứng", "long"],
  ]),
};
export const caseActions: Record<string, string> = {
  activate: "Kích hoạt",
  lock: "Tạm khóa",
  assign: "Tiếp nhận",
  resolve: "Hoàn tất xử lý",
  reject: "Từ chối",
  revoke: "Thu hồi",
  publish: "Công bố",
  hide: "Ẩn",
  submit: "Trình duyệt",
  approve: "Duyệt",
  supplement: "Yêu cầu bổ sung",
  resubmit: "Bổ sung và gửi lại",
  retry: "Kiểm tra ảnh",
  withdraw: "Rút đồng thuận",
  decline: "Từ chối lời mời",
  expire: "Ghi nhận hết hạn",
  appointment: "Đề xuất lịch và phí",
  work: "Bắt đầu thực hiện",
  cancel: "Hủy yêu cầu",
  accept: "Đồng ý",
};
export function caseRole(screen: string, action: string) {
  if (action === "create") return caseSpecs[screen]?.source;
  if (action === "resubmit") return "creator";
  if (["withdraw", "accept", "decline"].includes(action)) return "member";
  if (screen === "physical" && action === "cancel") return "either";
  return "staff";
}
export const caseCommand = z
  .object({
    screen: z.string().min(1).max(60),
    action: z.string().min(1).max(32),
    id: z.uuid().optional(),
    revision: z.number().int().nonnegative().optional(),
    title: z.string().trim().min(3).max(160).optional(),
    fields: z.record(z.string(), z.unknown()).default({}),
    reason: z.string().trim().min(5).max(1000),
    requestKey: z.uuid(),
  })
  .strict();
export function decisionFields(screen: string, action: string): IntakeField[] {
  if (action === "create" || action === "resubmit")
    return caseSpecs[screen].fields;
  if (screen === "physical" && action === "assign")
    return [["teamId", "Đội hỗ trợ", "id"]];
  if (screen === "physical" && action === "appointment")
    return [
      ["appointment", "Thời điểm hẹn", "time"],
      ["cost", "Chi phí (đồng)", "number"],
    ];
  if (screen === "physical" && action === "accept")
    return [["agreement", "Tôi đồng ý lịch hẹn và mức phí trên", "consent"]];
  if (screen === "b2b-review-cases" && action === "resolve")
    return [
      [
        "decision",
        "Kết luận",
        [
          "Giữ nguyên",
          "Cảnh báo",
          "Hạn chế",
          "Tạm dừng",
          "Thu hồi",
          "Khôi phục Pilot",
        ],
      ],
    ];
  return [];
}
export function casePayload(fields: IntakeField[]) {
  const shape: Record<string, z.ZodType> = {};
  for (const [key, , kind] of fields)
    shape[key] = Array.isArray(kind)
      ? z.enum(kind)
      : kind === "consent"
        ? z.literal(true)
        : kind === "number"
          ? z
              .number()
              .int()
              .min(key === "cost" ? 0 : 1)
              .max(1000000000)
          : kind === "time"
            ? z.iso.datetime({ offset: true })
            : kind === "date"
              ? z.iso.date()
              : kind === "id"
                ? z.uuid().toLowerCase()
                : z
                    .string()
                    .trim()
                    .min(1)
                    .max(kind === "long" ? 4000 : 250);
  return z.object(shape).strict();
}
export type CaseRow = {
  id: string;
  screen: string;
  title: string;
  status: string;
  revision: number;
  data: Record<string, unknown>;
  reason: string;
  updated_at: string;
  created_by: string;
  subject_id?: string;
  assigned_to?: string;
};
export const labScreens = [
  "donate-finance",
  "donate-payout",
  "auction-finance",
  "auction-lots",
  "live-chat",
  "auction-bids",
  "auction-orders",
  "auction-aftersales",
];
