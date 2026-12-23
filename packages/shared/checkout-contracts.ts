import { z } from "zod";

export const commerceId = z.uuid();
export const quantitySchema = z
  .number({ error: "Số lượng phải là số." })
  .int("Số lượng phải là số nguyên.")
  .min(1, "Số lượng phải lớn hơn 0.")
  .max(999, "Tối đa 999 sản phẩm cho mỗi SKU.");
const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1, "Trường này không được để trống.")
    .max(max, `Tối đa ${max} ký tự.`)
    .refine(
      (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
      "Nội dung có ký tự không hợp lệ.",
    );
export const recipientSchema = z
  .object({
    name: text(100),
    phone: z
      .string()
      .trim()
      .regex(/^\+?[0-9][0-9 ]{7,17}$/, "Số điện thoại không hợp lệ.")
      .refine((s) => {
        const n = s.replace(/\D/g, "").length;
        return n >= 8 && n <= 15;
      }, "Số điện thoại cần từ 8 đến 15 chữ số."),
    city: text(100),
    // Optional on historical order snapshots; every new quote requires it below.
    ward: z
      .string()
      .trim()
      .max(100)
      .refine(
        (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
        "Nội dung có ký tự không hợp lệ.",
      )
      .optional(),
    address: text(500),
  })
  .strict();
export const invoiceSchema = z
  .object({
    name: text(200),
    email: z.email("Email không hợp lệ.").max(254),
    taxCode: z
      .string()
      .trim()
      .max(30, "Tối đa 30 ký tự.")
      .regex(/^[A-Za-z0-9-]*$/, "Mã số thuế chỉ gồm chữ, số và dấu gạch nối.")
      .default(""),
    address: z
      .string()
      .trim()
      .max(500)
      .refine(
        (s) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(s),
        "Nội dung có ký tự không hợp lệ.",
      )
      .default(""),
  })
  .strict();
export const cartAddInput = z
  .object({ skuId: commerceId, quantity: quantitySchema })
  .strict();
export const cartChangeInput = z
  .object({
    revision: z.number().int().nonnegative(),
    quantity: quantitySchema.optional(),
    selected: z.boolean().optional(),
  })
  .strict()
  .refine(
    (v) => v.quantity !== undefined || v.selected !== undefined,
    "Chọn thay đổi giỏ hàng.",
  );
export const cartDeleteInput = z
  .object({ revision: z.number().int().nonnegative() })
  .strict();
export const checkoutInput = z
  .object({
    source: z.enum(["personal", "buy_now", "shared"]),
    sharedInviteId: commerceId.optional(),
    sharedRevision: z.number().int().nonnegative().optional(),
    items: z.array(cartAddInput).length(1).optional(),
    recipient: recipientSchema,
    addressId: commerceId.optional(),
    delivery: z.enum(["standard", "express"]),
    method: z.literal("cod"),
    invoice: invoiceSchema.optional(),
    code: z
      .string()
      .trim()
      .max(40)
      .regex(/^[a-zA-Z0-9_-]*$/)
      .transform((s) => s.toUpperCase())
      .default(""),
  })
  .strict()
  .superRefine((v, ctx) => {
    if (!v.recipient.ward?.trim())
      ctx.addIssue({
        code: "custom",
        path: ["recipient", "ward"],
        message: "Nhập phường/xã nhận hàng.",
      });
    if (
      (v.source === "shared" &&
        (!v.sharedInviteId || v.sharedRevision === undefined)) ||
      (v.source !== "shared" &&
        (v.sharedInviteId !== undefined || v.sharedRevision !== undefined))
    )
      ctx.addIssue({
        code: "custom",
        path: ["sharedInviteId"],
        message:
          "Giỏ chia sẻ cần đúng lời mời và phiên bản đã duyệt; nguồn khác không nhận phạm vi chia sẻ.",
      });
    if ((v.source === "buy_now") !== !!v.items)
      ctx.addIssue({
        code: "custom",
        path: ["items"],
        message:
          "Mua ngay cần đúng một SKU; giỏ cá nhân lấy dòng đã chọn từ máy chủ.",
      });
  });
export const placeCheckoutInput = z
  .object({
    quoteId: commerceId,
    requestKey: commerceId,
    policyVersionIds: z.array(commerceId).max(7).default([]),
  })
  .strict();
export const cartPriceInput = z
  .object({
    code: z
      .string()
      .trim()
      .max(40)
      .regex(/^[a-zA-Z0-9_-]*$/)
      .transform((s) => s.toUpperCase())
      .default(""),
    delivery: z.enum(["standard", "express"]).default("standard"),
  })
  .strict();
export const cancelOrderInput = z.object({ reason: text(500) }).strict();
export type CheckoutInput = z.infer<typeof checkoutInput>;
export type Recipient = z.infer<typeof recipientSchema>;
export type CartLine = {
  skuId: string;
  productId: string;
  shopId: string;
  shopName: string;
  name: string;
  variant: string | null;
  image: string | null;
  quantity: number;
  selected: boolean;
  unitPrice: number;
  available: number;
  purchasable: boolean;
};
export type CartSnapshot = {
  ownerId: string;
  id: string;
  revision: number;
  lines: CartLine[];
  selectedSubtotal: number;
};
export type QuoteLine = CartLine & { lineTotal: number; discount: number };
export type QuoteGroup = {
  shopId: string;
  shopName: string;
  lines: QuoteLine[];
  subtotal: number;
  shipping: number;
  discount: number;
  extraFees: number;
  total: number;
};
export type PolicySnapshot = {
  id: string;
  key: string;
  title: string;
  body: string;
  version: number;
  owner: string;
  effectiveAt: string;
};
export type CheckoutQuote = {
  policies?: PolicySnapshot[];
  id: string;
  createdAt: string;
  expiresAt: string;
  source: CheckoutInput["source"];
  cartId: string | null;
  revision: number | null;
  input: CheckoutInput;
  groups: QuoteGroup[];
  subtotal: number;
  shipping: number;
  discount: number;
  extraFees: number;
  total: number;
  voucherId: string | null;
  canConfirm: boolean;
  issues: string[];
};
export type BuyerOrder = {
  policies?: PolicySnapshot[];
  id: string;
  number: string;
  checkoutId: string | null;
  shopId: string;
  shopName: string;
  status: string;
  paymentStatus: "unpaid" | "pending" | "succeeded" | "failed";
  method: "cod" | "online";
  createdAt: string;
  recipient: Recipient;
  invoice: z.infer<typeof invoiceSchema> | null;
  delivery: string;
  subtotal: number;
  shipping: number;
  discount: number;
  extraFees: number;
  total: number;
  lines: {
    id?: string;
    code?: string;
    skuId: string;
    name: string;
    variant: string | null;
    quantity: number;
    unitPrice: number;
    discount: number;
    image: string | null;
  }[];
};
export type CheckoutState =
  | { status: "ready"; quote: CheckoutQuote }
  | { status: "placed"; checkoutId: string; orders: BuyerOrder[] };
export type CartPrice = Omit<CheckoutQuote, "input"> & { code: string };
export type PlaceResult =
  | Exclude<CheckoutState, { status: "ready" }>
  | { status: "changed"; quote: CheckoutQuote; changes: string[] };

export const MAX_CHECKOUT_TOTAL = 1_000_000_000_000;
export function moneyNumber(value: unknown): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0 || n > MAX_CHECKOUT_TOTAL)
    throw Error("Giá trị tiền vượt giới hạn hỗ trợ.");
  return n;
}
// Positive integer VND, half-up rounding. Cumulative allocation preserves every dong.
export function percentDiscount(base: number, rate: number, cap: number) {
  const b = BigInt(moneyNumber(base)),
    c = moneyNumber(cap);
  if (!Number.isInteger(rate) || rate < 1 || rate > 100)
    throw Error("Tỷ lệ giảm giá không hợp lệ.");
  return Math.min(c, Number((b * BigInt(rate) + 50n) / 100n));
}
export function allocateDiscount(bases: number[], discount: number): number[] {
  const total = bases.reduce((n, v) => n + BigInt(moneyNumber(v)), 0n),
    d = BigInt(moneyNumber(discount));
  if (d > total) throw Error("Giảm giá vượt tiền hàng hợp lệ.");
  if (total === 0n) return bases.map(() => 0);
  let cumulative = 0n,
    previous = 0n;
  return bases.map((v) => {
    cumulative += BigInt(v);
    const next = (cumulative * d * 2n + total) / (2n * total);
    const part = next - previous;
    previous = next;
    return Number(part);
  });
}

export function recipientAddress(value: {
  address: string;
  city: string;
  ward?: string | null;
}) {
  return [value.address, value.ward, value.city].filter(Boolean).join(", ");
}
