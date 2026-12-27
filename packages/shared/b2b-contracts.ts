import { z } from "zod";
import { businessNeedsSchema } from "./business-contracts";
const text = (max = 200) => z.string().trim().min(1).max(max);
export const b2bPolicyInput = z
  .object({
    title: text(),
    periodDays: z.union([z.literal(90), z.literal(180)]),
    minSample: z.number().int().min(1).max(100000),
    minCompletionPct: z.number().min(0).max(100),
    minOnTimePct: z.number().min(0).max(100),
    maxDefectPct: z.number().min(0).max(100),
    minRating: z.number().min(1).max(5),
    maxOpenOrders: z.number().int().min(1).max(1000),
    maxOrderValue: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    methodology: text(10000),
  })
  .strict();
export const b2bAssessmentInput = z
  .object({
    shopId: z.uuid(),
    capability: text(80),
    skuIds: z.array(z.uuid()).min(1).max(100),
    moq: z.number().int().positive(),
    maxLot: z.number().int().positive(),
    capacity: z.number().int().positive(),
    leadDays: z.number().int().min(1).max(730),
    evidence: text(10000),
  })
  .strict()
  .refine(
    (v) => v.moq <= v.maxLot && v.maxLot <= v.capacity,
    "MOQ, lô tối đa và công suất không hợp lệ.",
  );
export const b2bGateInput = z
  .object({
    gate: z.enum(["performance", "identity", "capacity", "commitment"]),
    result: z.enum(["pass", "fail", "needs_info"]),
    evidence: text(10000),
    revision: z.number().int().min(0),
    requestKey: z.uuid(),
  })
  .strict();
export const b2bGrantInput = z
  .object({
    assessmentId: z.uuid(),
    policyId: z.uuid(),
    expiresAt: z.iso.datetime({ offset: true }),
    reason: text(1000),
    requestKey: z.uuid(),
  })
  .strict();
export const b2bOfferInput = z
  .object({
    grantId: z.uuid(),
    skuId: z.uuid(),
    price: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    moq: z.number().int().positive(),
    maxLot: z.number().int().positive(),
    leadDays: z.number().int().positive().max(730),
    requestKey: z.uuid(),
  })
  .strict()
  .refine((v) => v.moq <= v.maxLot, "MOQ không vượt lô tối đa.");
export const b2bRfqInput = z
  .object({
    title: text(),
    description: text(10000),
    needs: businessNeedsSchema,
    skuId: z.uuid().nullable(),
    quantity: z.number().int().min(1).max(1000000),
    deadline: z.iso.datetime({ offset: true }),
    deliveryCity: text(100),
    requestKey: z.uuid(),
  })
  .strict();
export const b2bQuoteInput = z
  .object({
    rfqId: z.uuid(),
    offerId: z.uuid(),
    unitPrice: z.number().int().positive().max(Number.MAX_SAFE_INTEGER),
    shipping: z.number().int().min(0).max(1000000000),
    expiresAt: z.iso.datetime({ offset: true }),
    deliveryAt: z.iso.datetime({ offset: true }),
    paymentDueAt: z.iso.datetime({ offset: true }),
    terms: text(10000),
    requestKey: z.uuid(),
  })
  .strict();
export const b2bSave = z
  .object({
    data: z.unknown(),
    revision: z.number().int().min(0).optional(),
    requestKey: z.uuid(),
  })
  .strict();
export const b2bAction = z
  .object({
    action: z.enum([
      "submit",
      "approve",
      "reject",
      "supplement",
      "publish",
      "hide",
      "suspend",
      "revoke",
      "restore",
    ]),
    revision: z.number().int().min(0),
    reason: text(1000),
    requestKey: z.uuid(),
  })
  .strict();
