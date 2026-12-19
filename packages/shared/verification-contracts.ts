import { z } from "zod";
export const claimKinds = [
  "verified",
  "inclusive",
  "owned",
  "made",
  "benefit",
] as const;
export const claimKind = z.enum(claimKinds);
// Preview groupings never participate in claim validation or authorization.
export const sampleInclusionKind = z.enum(["owned", "benefit", "made"]);
export const sampleInclusionConfig = z
  .object({
    version: z.literal(1),
    groups: z
      .array(
        z
          .object({
            kind: sampleInclusionKind,
            productIds: z.array(z.string().min(1).max(100)).min(1).max(12),
          })
          .strict(),
      )
      .min(1)
      .max(3),
  })
  .strict();
export type SampleInclusionGroup = {
  kind: z.infer<typeof sampleInclusionKind>;
  shopId: string;
  shopName: string;
  productIds: string[];
};
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Vui lòng nhập thông tin.")
    .max(max)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    );
export const publicationVersion = "verification-publication-v1";
export const labelDefinitions = {
  verified: {
    name: "Đã xác minh",
    scope: "Người bán hoặc người đại diện",
    meaning: "Danh tính, tư cách tham gia và quyền bán đã được xem xét.",
    criteria:
      "Hồ sơ bán hàng được duyệt; danh tính và quyền đại diện còn hợp lệ.",
    limits:
      "Không bảo đảm chất lượng, nguồn gốc từng sản phẩm, năng lực hoặc thời hạn giao hàng.",
  },
  inclusive: {
    name: "Doanh nghiệp hòa nhập",
    scope: "Doanh nghiệp",
    meaning:
      "Doanh nghiệp có hoạt động hòa nhập đã được xem xét theo hồ sơ riêng.",
    criteria:
      "Hồ sơ doanh nghiệp hoặc đại diện hợp lệ, có thông tin đăng ký và bằng chứng hoạt động hòa nhập.",
    limits:
      "Đây không phải chứng nhận nhà nước. Hồ sơ đang chờ duyệt chưa tạo nhãn. Không suy ra mọi sản phẩm do NKT sản xuất.",
  },
  owned: {
    name: "NKT làm chủ",
    scope: "Chủ thể kinh doanh",
    meaning: "Người khuyết tật sở hữu và điều hành hoạt động kinh doanh.",
    criteria:
      "Bằng chứng về quyền sở hữu, điều hành được người xét duyệt độc lập chấp thuận.",
    limits: "Hàng hóa bán lại không tự nhận nhãn NKT sản xuất.",
  },
  made: {
    name: "NKT sản xuất",
    scope: "Một SKU cụ thể",
    meaning:
      "Người khuyết tật trực tiếp tham gia làm ra mã hàng đã được xét duyệt.",
    criteria:
      "Chọn chính xác SKU thuộc gian hàng và cung cấp chứng cứ sản xuất cho SKU đó.",
    limits:
      "Không áp dụng cho SKU cùng dòng, biến thể khác hoặc toàn bộ gian hàng.",
  },
  benefit: {
    name: "Doanh nghiệp Vì NKT",
    scope: "Chủ thể kinh doanh và hoạt động đã duyệt",
    meaning:
      "Có cơ chế tạo lợi ích kinh tế cho người khuyết tật theo nội dung được duyệt.",
    criteria:
      "Cung cấp mô tả hoạt động, cơ chế lợi ích và bằng chứng để xét duyệt riêng.",
    limits:
      "Không xác nhận mức đóng góp cố định hoặc khoản trích trên từng đơn hàng.",
  },
} as const;
export const claimSubmission = z
  .object({
    requestId: z.uuid(),
    shopId: z.uuid(),
    kind: claimKind,
    skuId: z.uuid().nullable(),
    evidenceId: z.uuid(),
    summary: text(2000),
    publishConsent: z.boolean(),
    contentId: z.uuid(),
  })
  .strict()
  .refine((x) => (x.kind === "made") === (x.skuId !== null), {
    path: ["skuId"],
    message: "Chỉ nhãn NKT sản xuất cần chọn đúng một SKU.",
  });
export const reportSubmission = z
  .object({
    requestId: z.uuid(),
    targetType: z.enum(["shop", "sku", "claim"]),
    targetId: z.uuid(),
    reason: text(2000),
    evidenceId: z.uuid().nullable(),
  })
  .strict();
export const evidenceMimeTypes = [
  "image/jpeg",
  "image/png",
  "application/pdf",
] as const;
export const evidenceMimeType = z.enum(evidenceMimeTypes);
export type EvidenceMimeType = z.infer<typeof evidenceMimeType>;
export const evidenceSubmission = z
  .object({
    purpose: z.enum(["claim", "report"]),
    name: text(100).refine(
      (s) => !/[\\/\r\n\u0000-\u001f]/.test(s),
      "Tên tệp không hợp lệ.",
    ),
    mime: evidenceMimeType,
    base64: z
      .string()
      .min(4)
      .max(2_796_208)
      .regex(/^[A-Za-z0-9+/]+={0,2}$/),
  })
  .strict();
export const claimReview = z
  .object({
    decision: z.enum(["approved", "rejected", "needs_info", "revoked"]),
    reason: text(2000),
    validUntil: z.iso.datetime().optional(),
    summary: text(2000).optional(),
  })
  .strict();
export const reportReview = z
  .object({
    status: z.enum(["processing", "needs_info", "closed"]),
    resolution: text(2000),
  })
  .strict();
export const taskAssignment = z
  .object({
    assigneeId: z.uuid().nullable(),
    expectedAssigneeId: z.uuid().nullable(),
    reason: text(2000),
  })
  .strict();
export const verificationTaskType = z.enum(["claim", "report"]);
export const publicClaimSchema = z.object({
  id: z.uuid(),
  shopId: z.uuid(),
  skuId: z.uuid().nullable(),
  kind: claimKind,
  summary: z.string(),
  validFrom: z.string(),
  validUntil: z.string(),
});
export type PublicClaim = z.infer<typeof publicClaimSchema>;
export type ClaimKind = z.infer<typeof claimKind>;
export function validClaim(c: PublicClaim, now = Date.now()) {
  return Date.parse(c.validFrom) <= now && Date.parse(c.validUntil) > now;
}
