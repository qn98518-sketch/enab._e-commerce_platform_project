import { z } from "zod";
import { note, instant, validRange } from "../common/commerce";
export { period, listing } from "../finance/contracts";
import { period } from "../finance/contracts";
export const analytics = period.safeExtend({
  productId: z.string().trim().min(1).max(100),
});
export const cost = z.strictObject({
  incurredAt: instant,
  amount: z.int().min(1).max(1e12),
  description: note,
});
export const expense = cost.extend({ id: z.uuid() });
export const changeCost = cost.extend({ revision: z.int().positive() });
const offer = z.strictObject({
  title: note,
  from: instant,
  to: instant,
  percent: z.int().min(1).max(100),
  budget: z.int().min(1).max(1e12),
  funding: z.literal("seller"),
  skus: z.array(z.uuid()).min(1).max(100),
});
export const promotion = offer.extend({ id: z.uuid() }).refine(validRange);
export const changeOffer = offer
  .extend({ revision: z.int().positive() })
  .refine(validRange);
export const review = z.strictObject({
  lineId: z.uuid(),
  rating: z.int().min(1).max(5),
  body: note,
  publicName: z.string().trim().min(1).max(80).optional(),
});
export const reply = z.strictObject({ body: note });
