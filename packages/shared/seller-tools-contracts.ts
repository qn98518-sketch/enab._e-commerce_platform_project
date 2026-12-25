import { z } from "zod";
import { evidenceFile, productFields } from "./workspace-contracts";
export const sellerId = z.uuid();
export const sellerText = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v),
      "Nội dung có ký tự không hợp lệ.",
    );
export const sellerScope = z.object({ shopId: sellerId.optional() }).strict();
export const sellerPage = sellerScope.extend({
  offset: z.coerce.number().int().min(0).max(100000).default(0),
});
export const sellerPeriod = sellerPage
  .extend({ from: z.iso.date().optional(), to: z.iso.date().optional() })
  .refine(
    (v) => !v.from || !v.to || v.from < v.to,
    "Ngày kết thúc phải sau ngày bắt đầu; mốc kết thúc không bao gồm trong kỳ.",
  );
export const delegationInvite = z
  .object({
    requestKey: sellerId,
    draftId: sellerId,
    email: z
      .email()
      .max(254)
      .transform((v) => v.trim().toLowerCase()),
    permission: z.enum(["view", "edit"]),
    days: z.union([z.literal(1), z.literal(7), z.literal(30)]),
  })
  .strict();
export const delegationSave = z
  .object({
    revision: z.number().int().positive(),
    data: productFields.omit({ originEvidenceIds: true }),
  })
  .strict();
export const delegationReason = z.object({ reason: sellerText(500) }).strict();
export const sellerExpense = z
  .object({
    requestKey: sellerId,
    incurredOn: z.iso.date(),
    amount: z.number().int().positive().max(1e12),
    note: sellerText(2000),
  })
  .strict();
export const sellerExpenseUpdate = sellerExpense
  .omit({ requestKey: true })
  .extend({ revision: z.number().int().positive() });
export const sellerPromotion = z
  .object({
    requestKey: sellerId,
    code: sellerText(40).regex(/^[A-Z0-9_-]+$/),
    title: sellerText(200),
    startsAt: z.iso.datetime({ offset: true }),
    endsAt: z.iso.datetime({ offset: true }),
    percent: z.number().int().min(1).max(100),
    minimum: z.number().int().min(0).max(1e12),
    cap: z.number().int().positive().max(1e12),
    budget: z.number().int().positive().max(1e12),
    maxUses: z.number().int().positive().max(100000),
    perUser: z.number().int().positive().max(1000),
    skus: z.array(sellerId).min(1).max(100),
    funding: z.literal("seller"),
  })
  .strict()
  .refine(
    (v) =>
      Date.parse(v.startsAt) < Date.parse(v.endsAt) &&
      v.cap <= v.budget &&
      v.perUser <= v.maxUses &&
      new Set(v.skus).size === v.skus.length,
    "Kiểm tra ngày, ngân sách, giới hạn và SKU không trùng.",
  );
export const sellerReviewReply = z
  .object({ revision: z.number().int().min(0), body: sellerText(3000) })
  .strict();
export const sellerServiceBooking = z
  .object({
    requestKey: sellerId,
    slotId: sellerId,
    expectedFee: z.number().int().min(0).max(1e12),
  })
  .strict();

export const quickReplyInput = z
  .object({
    requestKey: sellerId,
    title: sellerText(100),
    body: sellerText(1200),
    revision: z.number().int().positive().optional(),
  })
  .strict();

export const financeProofInput = z
  .object({
    requestKey: sellerId,
    kind: z.enum(["destination", "entry", "settlement", "payout"]),
    settlementId: sellerId.optional(),
    orderId: sellerId.optional(),
    sourceEntryId: sellerId.optional(),
    refundId: sellerId.optional(),
    destinationId: sellerId.optional(),
    payoutId: sellerId.optional(),
    entryKind: z.enum(["sale", "fee", "refund", "adjustment"]).optional(),
    amount: z.number().int().min(-1e12).max(1e12),
    reference: sellerText(150),
    note: sellerText(2000).min(3),
    occurredAt: z.iso.datetime({ offset: true }),
    attachment: evidenceFile,
  })
  .strict()
  .superRefine((v, c) => {
    const allowed =
      v.kind === "destination"
        ? ["destinationId"]
        : v.kind === "entry"
          ? [
              "settlementId",
              "orderId",
              "entryKind",
              ...(v.entryKind === "refund" ? ["refundId"] : []),
              ...(v.entryKind === "adjustment" ? ["sourceEntryId"] : []),
            ]
          : v.kind === "payout"
            ? ["settlementId", "payoutId"]
            : ["settlementId"];
    for (const k of [
      "settlementId",
      "orderId",
      "sourceEntryId",
      "refundId",
      "destinationId",
      "payoutId",
      "entryKind",
    ] as const)
      if (allowed.includes(k) !== (v[k] !== undefined))
        c.addIssue({
          code: "custom",
          path: [k],
          message: "Chọn đúng liên kết và loại chứng từ.",
        });
    if (
      v.kind === "destination"
        ? v.amount !== 0
        : v.kind === "entry"
          ? v.amount === 0
          : v.amount < 0
    )
      c.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Kiểm tra số tiền theo loại chứng từ.",
      });
  });
export const financeDecision = z
  .object({
    decision: z.enum(["approved", "rejected"]),
    reason: sellerText(2000).min(3, "Nhập căn cứ quyết định ít nhất 3 ký tự."),
    observedAccount: z
      .string()
      .regex(/^[0-9]{6,30}$/)
      .optional(),
  })
  .strict();
export const settlementInput = z
  .object({ requestKey: sellerId, from: z.iso.date(), to: z.iso.date() })
  .strict()
  .refine((v) => v.from < v.to, "Kỳ kết thúc phải sau ngày bắt đầu.");
export const payoutRequest = z
  .object({
    requestKey: sellerId,
    settlementId: sellerId,
    destinationId: sellerId,
  })
  .strict();

export const parcelInput = z
  .object({
    requestKey: sellerId,
    carrier: sellerText(100),
    tracking: sellerText(100),
    items: z
      .array(
        z
          .object({
            itemId: sellerId,
            quantity: z.number().int().positive().max(1000000),
          })
          .strict(),
      )
      .min(1)
      .max(100),
  })
  .strict()
  .refine(
    (v) => new Set(v.items.map((i) => i.itemId)).size === v.items.length,
    "Mỗi dòng hàng chỉ xuất hiện một lần trong kiện.",
  );
export const parcelProofInput = z
  .object({
    requestKey: sellerId,
    shipmentId: sellerId.optional(),
    event: z.enum(["handover", "delivered", "failed", "shipping", "returned"]),
    restock: z.boolean().default(false),
    reference: sellerText(150),
    note: sellerText(2000).min(3),
    occurredAt: z.iso.datetime({ offset: true }),
    attachment: evidenceFile,
  })
  .strict()
  .refine(
    (v) =>
      (v.event === "handover") === (v.shipmentId === undefined) &&
      (!v.restock || v.event === "returned"),
    "Chọn đúng kiện/sự kiện; chỉ hoàn kiện mới có kiểm hàng nhập lại.",
  );
