import { z } from "zod";
import { note, instant, dateRange, validRange } from "../common/commerce";
import { page } from "../seller/contracts";
const amount = z.int().min(0).max(1_000_000_000_000);
export const period = z.strictObject({ ...dateRange }).refine(validRange);
export const listing = page
  .extend({
    ...dateRange,
    status: z
      .enum([
        "held",
        "disputed",
        "pending",
        "succeeded",
        "open",
        "paid",
        "processing",
        "matched",
        "unknown",
        "approved",
        "rejected",
      ])
      .optional(),
  })
  .refine(validRange);
export const create = z
  .strictObject({
    id: z.uuid(),
    storeId: z.uuid(),
    from: instant,
    to: instant,
    fees: amount,
    deductions: amount,
    basis: note,
  })
  .refine(validRange);
export const dispute = z.strictObject({
  id: z.uuid(),
  lineId: z.uuid(),
  description: note,
  evidence: note,
});
export const resolve = z.strictObject({
  adjustment: z.int().min(-1e12).max(1e12),
  reason: note,
});
export const payout = z.strictObject({
  id: z.uuid(),
  last4: z.string().regex(/^\d{4}$/),
});
export const callback = z.strictObject({
  reference: z.string().max(80),
  result: z.enum(["unknown", "paid"]),
});
