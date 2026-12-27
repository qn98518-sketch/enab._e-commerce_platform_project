import { z } from "zod";
import type { BuyerOrder } from "./checkout-contracts";
export const fulfilmentId = z.uuid();
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine(
      (v) => !/[\u0000-\u001f]/.test(v),
      "Nội dung có ký tự không hợp lệ.",
    );
export const fulfilmentPage = z
  .object({
    shopId: fulfilmentId.optional(),
    q: z
      .string()
      .trim()
      .max(40)
      .regex(/^(EN-)?[0-9]*$/i)
      .default(""),
    status: z
      .enum([
        "",
        "awaiting",
        "packing",
        "delivery",
        "overdue",
        "pending",
        "confirmed",
        "processing",
        "shipping",
        "delivered",
        "completed",
        "cancelled",
        "failed_delivery",
      ])
      .default(""),
    days: z.coerce
      .number()
      .refine((n) => [0, 7, 30].includes(n))
      .default(7),
    from: z.iso.date().optional(),
    to: z.iso.date().optional(),
    offset: z.coerce.number().int().min(0).max(10000).default(0),
  })
  .strict();
export const sellerCommand = z
  .object({
    requestKey: fulfilmentId,
    expectedStatus: z.enum(["pending", "confirmed", "processing"]),
    target: z.enum(["confirmed", "processing", "shipping", "cancelled"]),
    reason: z.string().trim().max(500).default(""),
    carrier: z.string().trim().max(100).default(""),
    tracking: z.string().trim().max(100).default(""),
  })
  .strict()
  .superRefine((v, c) => {
    if (v.target === "cancelled" && !v.reason)
      c.addIssue({
        code: "custom",
        path: ["reason"],
        message: "Nhập lý do hủy.",
      });
    if (v.target === "shipping" && (!v.carrier || !v.tracking))
      c.addIssue({
        code: "custom",
        path: ["tracking"],
        message: "Nhập đơn vị vận chuyển và mã bàn giao/vận đơn.",
      });
    if (v.target !== "shipping" && (v.carrier || v.tracking))
      c.addIssue({
        code: "custom",
        path: ["carrier"],
        message: "Vận đơn chỉ dùng ở bước bàn giao.",
      });
    if (
      ![v.reason, v.carrier, v.tracking].every(
        (x) => !/[\u0000-\u001f]/.test(x),
      )
    )
      c.addIssue({
        code: "custom",
        message: "Nội dung có ký tự không hợp lệ.",
      });
  });
export const manualProofInput = z
  .object({
    requestKey: fulfilmentId,
    kind: z.enum(["delivery", "cod_receipt"]),
    amount: z.number().int().positive().max(Number.MAX_SAFE_INTEGER).nullable(),
    reference: text(150),
    occurredAt: z.iso.datetime({ offset: true }),
    note: text(500),
    fileName: text(180).refine(
      (v) => !/[\\/]/.test(v),
      "Tên tệp không hợp lệ.",
    ),
    mimeType: z.enum(["application/pdf", "image/jpeg", "image/png"]),
    base64: z
      .string()
      .min(4)
      .max(2796204)
      .regex(
        /^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/,
      ),
  })
  .strict()
  .superRefine((v, c) => {
    if ((v.kind === "delivery") !== (v.amount === null))
      c.addIssue({
        code: "custom",
        path: ["amount"],
        message: "Chỉ chứng từ thu COD mới có số tiền.",
      });
  });
export const manualProofDecision = z
  .object({ decision: z.enum(["approved", "rejected"]), reason: text(500) })
  .strict();
export type ManualProof = {
  id: string;
  orderId: string;
  kind: "delivery" | "cod_receipt";
  amount: number | null;
  reference: string;
  occurredAt: string;
  note: string;
  fileName: string;
  mimeType: string;
  status: "submitted" | "approved" | "rejected";
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
};
export type SellerOrder = BuyerOrder & {
  updatedAt: string;
  confirmBy?: string | null;
  handoverBy?: string | null;
  cancelReason?: string | null;
  shipments: {
    id: string;
    carrier: string;
    tracking: string;
    status: string;
  }[];
  proofs: ManualProof[];
};
export type SellerOrderPage = {
  items: SellerOrder[];
  hasMore: boolean;
  summary: {
    pending: number;
    processing: number;
    shipping: number;
    unpaidDelivered: number;
  };
};
export type ManualReviewPage = {
  items: (ManualProof & {
    orderNumber: string;
    shopName: string;
    orderStatus: string;
    total: number;
  })[];
  hasMore: boolean;
};
