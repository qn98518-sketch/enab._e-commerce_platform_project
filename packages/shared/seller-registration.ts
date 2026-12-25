import { z } from "zod";
import { addressSchema, emailSchema } from "./account-contracts";
const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Tối đa ${max} ký tự.`)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    )
    .default("");
export const sellerTypes = [
  "individual",
  "representative",
  "organization",
] as const;
export const salesChannelOptions = [
  { key: "marketplace", label: "Sàn thương mại điện tử" },
  { key: "social", label: "Mạng xã hội" },
  { key: "website", label: "Website riêng" },
  { key: "offline", label: "Cửa hàng, chợ hoặc hội chợ" },
  { key: "other", label: "Kênh khác" },
] as const;
const contact = z
  .object({
    fullName: optionalText(150),
    birthDate: z.union([z.literal(""), z.iso.date()]).default(""),
    phone: optionalText(30),
    email: z.union([z.literal(""), emailSchema]).default(""),
    address: optionalText(500),
  })
  .strict();
const business = z
  .object({
    productTypes: optionalText(1000),
    categories: z
      .array(z.string().trim().min(1).max(120))
      .max(20)
      .refine((a) => new Set(a).size === a.length, "Ngành hàng bị trùng.")
      .default([]),
    hasSoldBefore: z.boolean().nullable().default(null),
    channels: z
      .array(z.enum(["marketplace", "social", "website", "offline", "other"]))
      .max(5)
      .refine((a) => new Set(a).size === a.length, "Kênh bán bị trùng.")
      .default([]),
    otherChannel: optionalText(200),
  })
  .strict();
export const applicationFields = z
  .object({
    sellerType: z.enum(sellerTypes),
    name: optionalText(200).refine(
      (s) => s.length > 0,
      "Nhập tên người bán/gian hàng.",
    ),
    description: optionalText(2000),
    representative: optionalText(150),
    registration: optionalText(100),
    scope: z.enum(["", "sell", "view"]).default(""),
    expires: z.union([z.literal(""), z.iso.date()]).default(""),
    priority: z.boolean().default(false),
    representedType: z
      .enum(["individual", "organization"])
      .default("individual"),
    representedEmail: z.union([z.literal(""), emailSchema]).default(""),
    contact: contact.default({
      fullName: "",
      birthDate: "",
      phone: "",
      email: "",
      address: "",
    }),
    business: business.default({
      productTypes: "",
      categories: [],
      hasSoldBefore: null,
      channels: [],
      otherChannel: "",
    }),
    editorStep: z.number().int().min(1).max(4).default(1),
  })
  .strict();
export type ApplicationFields = z.infer<typeof applicationFields>;
export type SellerApplication = {
  id: string;
  code?: string;
  created_at?: string;
  updated_at?: string;
  seller_id: string;
  seller_type: string;
  status: string;
  revision: number;
  priority_status?: string;
  priority_reason?: string;
  decision_reason?: string;
  shop_id?: string | null;
  details: Partial<ApplicationFields>;
  resumed?: boolean;
};
export function normalizeApplication(v: ApplicationFields): ApplicationFields {
  return {
    ...v,
    registration: v.registration.trim(),
    ...(v.sellerType === "individual"
      ? {
          representative: "",
          registration: "",
          scope: "" as const,
          expires: "",
          priority: false,
          representedType: "individual" as const,
          representedEmail: "",
        }
      : v.sellerType === "organization"
        ? { representedType: "organization" as const, representedEmail: "" }
        : {
            priority: false,
            ...(v.representedType === "individual"
              ? { registration: "" }
              : { representedEmail: "" }),
          }),
    contact: {
      ...v.contact,
      birthDate: v.sellerType === "individual" ? v.contact.birthDate : "",
    },
    business: {
      ...v.business,
      channels: v.business.hasSoldBefore === false ? [] : v.business.channels,
      otherChannel:
        v.business.hasSoldBefore === true &&
        v.business.channels.includes("other")
          ? v.business.otherChannel
          : "",
    },
  };
}
export const applicationReady = applicationFields.superRefine((v, ctx) => {
  const issue = (path: string, message: string) =>
    ctx.addIssue({ code: "custom", path: path.split("."), message });
  if (!v.contact.fullName)
    issue("contact.fullName", "Nhập họ tên người liên hệ.");
  if (!addressSchema.shape.phone.safeParse(v.contact.phone).success)
    issue("contact.phone", "Nhập số điện thoại hợp lệ, từ 8 đến 15 chữ số.");
  if (!emailSchema.safeParse(v.contact.email).success)
    issue("contact.email", "Nhập email liên hệ hợp lệ.");
  if (!v.contact.address) issue("contact.address", "Nhập địa chỉ liên hệ.");
  const today = new Intl.DateTimeFormat("sv-SE", {
    timeZone: "Asia/Ho_Chi_Minh",
  }).format(new Date());
  if (
    v.sellerType === "individual" &&
    (!v.contact.birthDate || v.contact.birthDate > today)
  )
    issue("contact.birthDate", "Nhập ngày sinh hợp lệ, không ở tương lai.");
  if (!v.business.productTypes)
    issue("business.productTypes", "Mô tả loại sản phẩm dự định bán.");
  if (!v.business.categories.length)
    issue("business.categories", "Chọn ít nhất một ngành hàng.");
  if (v.business.hasSoldBefore === null)
    issue("business.hasSoldBefore", "Cho biết bạn đã từng bán hàng hay chưa.");
  if (v.business.hasSoldBefore === true && !v.business.channels.length)
    issue("business.channels", "Chọn ít nhất một kênh đã bán hàng.");
  if (
    v.business.hasSoldBefore === true &&
    v.business.channels.includes("other") &&
    !v.business.otherChannel
  )
    issue("business.otherChannel", "Mô tả kênh bán khác.");
  if (v.sellerType !== "individual") {
    if (!v.representative)
      issue("representative", "Nhập họ tên người đại diện.");
    if (v.scope !== "sell") issue("scope", "Cần có phạm vi được bán hàng.");
    if (!v.expires || v.expires < today)
      issue("expires", "Cần giấy ủy quyền còn hiệu lực.");
  }
  if (
    v.sellerType === "organization" ||
    (v.sellerType === "representative" && v.representedType === "organization")
  ) {
    if (!canonicalRegistration(v.registration))
      issue("registration", "Nhập mã đăng ký/mã số thuế của chủ thể.");
  } else if (v.sellerType === "representative" && !v.representedEmail)
    issue("representedEmail", "Nhập email của cá nhân được đại diện.");
});
export function canonicalRegistration(value: string) {
  return value.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}
export function applicationSubjectKey(
  v: Pick<
    ApplicationFields,
    "sellerType" | "representedType" | "registration" | "representedEmail"
  >,
  ownerEmail: string,
) {
  if (v.sellerType === "individual")
    return "person:" + ownerEmail.trim().toLowerCase();
  if (v.sellerType === "organization" || v.representedType === "organization")
    return "organization:" + canonicalRegistration(v.registration);
  return "person:" + v.representedEmail.trim().toLowerCase();
}
export const applicationStateLabels: Record<string, string> = {
  draft: "Bản nháp",
  pending: "Chờ duyệt",
  submitted: "Chờ duyệt",
  needs_info: "Cần bổ sung",
  approved: "Đã duyệt",
  rejected: "Bị từ chối",
  appealed: "Đang khiếu nại",
};
export function applicationCta(status: string) {
  return (
    (
      {
        draft: "Tiếp tục hồ sơ",
        needs_info: "Bổ sung hồ sơ",
        pending: "Theo dõi hồ sơ",
        submitted: "Theo dõi hồ sơ",
        appealed: "Theo dõi khiếu nại",
        approved: "Vào Seller Hub",
        rejected: "Sửa và gửi lại",
      } as Record<string, string>
    )[status] ?? "Xem hồ sơ"
  );
}
