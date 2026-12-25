import { z } from "zod";
import type { BuyerOrder } from "./checkout-contracts";
export const buyerId = z.uuid();
export const buyerPage = z
  .object({
    q: z.string().trim().max(80).default(""),
    status: z
      .enum([
        "all",
        "pending",
        "confirmed",
        "processing",
        "shipping",
        "delivered",
        "completed",
        "cancelled",
        "failed_delivery",
      ])
      .default("all"),
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
  })
  .strict();
const safeControl = (s: string) =>
  !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(s);
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(3, "Nhập ít nhất 3 ký tự.")
    .max(max)
    .refine(safeControl, "Nội dung có ký tự không hợp lệ.");
export const buyerFile = z
  .object({
    name: z
      .string()
      .min(1)
      .max(120)
      .refine(
        (s) => !/[\u0000-\u001f\u007f\\/]/.test(s),
        "Tên tệp không hợp lệ.",
      ),
    mime: z.enum(["image/jpeg", "image/png", "image/webp"]),
    data: z.string().min(4).max(1400000),
  })
  .strict();
export const buyerReturn = z
  .object({
    requestKey: z.uuid(),
    itemId: z.uuid(),
    quantity: z.number().int().min(1).max(999),
    reason: text(500),
    detail: z
      .string()
      .trim()
      .max(2000)
      .refine(safeControl, "Nội dung có ký tự không hợp lệ.")
      .default(""),
    resolution: z.enum(["return", "refund", "exchange"]),
    file: buyerFile.optional(),
  })
  .strict();
export const buyerCaseAction = z
  .object({
    requestKey: z.uuid(),
    action: z.enum(["supplement", "appeal"]),
    message: text(2000),
    file: buyerFile.optional(),
  })
  .strict();
export const buyerReview = z
  .object({
    version: z.number().int().nonnegative(),
    stars: z.number().int().min(1).max(5),
    body: z
      .string()
      .trim()
      .max(3000)
      .refine(safeControl, "Nội dung có ký tự không hợp lệ."),
  })
  .strict();
export const sellerCaseAction = z
  .object({
    requestKey: z.uuid(),
    expectedStatus: z.string().max(30),
    action: z.enum([
      "reviewing",
      "needs_info",
      "approved",
      "rejected",
      "received",
      "closed",
    ]),
    message: text(2000),
  })
  .strict();
export type CaseEvent = {
  id: string;
  kind: string;
  message: string;
  at: string;
  fileName: string | null;
  actor: "buyer" | "shop";
};
export type BuyerCase = {
  id: string;
  serverNow: string;
  orderId: string;
  orderNumber: string;
  itemId: string;
  name: string;
  quantity: number;
  resolution: string;
  reason: string;
  detail: string;
  status: string;
  reply: string | null;
  createdAt: string;
  decisionAt: string | null;
  decisionReason: string | null;
  appealStatus: string | null;
  appealUntil: string | null;
  events: CaseEvent[];
  refunds: {
    id: string;
    amount: number;
    status: string;
    createdAt: string;
    settledAt: string | null;
    failure: string | null;
  }[];
};
export type BuyerReview = {
  itemId: string;
  stars: number;
  body: string;
  version: number;
  updatedAt: string;
  reply: string | null;
  visibility: string;
};
export type BuyerDetail = {
  order: BuyerOrder;
  canCancel: boolean;
  serverNow: string;
  deliveredAt: string | null;
  returnUntil: string | null;
  reviewUntil: string | null;
  lines: {
    id: string;
    skuId: string;
    code: string;
    name: string;
    quantity: number;
    remaining: number;
    canReview: boolean;
  }[];
  events: { id: string; status: string; reason: string | null; at: string }[];
  shipments: {
    id: string;
    carrier: string;
    tracking: string | null;
    status: string;
    updatedAt: string;
    eta: string | null;
    deliveredAt: string | null;
    failure: string | null;
    events: { status: string; reason: string | null; at: string }[];
  }[];
  cases: BuyerCase[];
  reviews: BuyerReview[];
};
export type BuyerOrderPage = {
  items: BuyerOrder[];
  total: number;
  hasMore: boolean;
  summary: {
    total: number;
    pending: number;
    shipping: number;
    reviewCount: number;
    needsInfo: number;
    cases: number;
  };
};

export const buyerCasePage = z
  .object({
    status: z
      .enum([
        "all",
        "opened",
        "reviewing",
        "needs_info",
        "approved",
        "rejected",
        "received",
        "disputed",
        "closed",
      ])
      .default("all"),
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
    shopId: z.uuid().optional(),
  })
  .strict();
export type BuyerList<T> = { items: T[]; total: number; hasMore: boolean };
