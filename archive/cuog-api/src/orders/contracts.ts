import { z } from "zod";
import { dateRange, validRange, instant, note } from "../common/commerce";
import { page } from "../seller/contracts";
import { eventType } from "./carrier";
export const filters = page
  .extend({
    ...dateRange,
    reference: z.string().trim().min(1).max(100).optional(),
    status: z
      .enum([
        "pending",
        "processing",
        "shipping",
        "failed_delivery",
        "confirmed",
        "preparing",
        "handed_over",
        "in_transit",
        "delivered",
        "completed",
        "cancelled",
        "failed",
        "returned",
      ])
      .optional(),
  })
  .refine(validRange);
export const pack = z.strictObject({
  lineId: z.uuid(),
  requestKey: z.uuid().optional(),
  quantity: z.int().positive(),
});
export const handover = z.strictObject({
  receivedBy: note,
  receipt: z.string().trim().min(1).max(150),
});
export const pickup = z.strictObject({ slot: instant });
export const event = z
  .strictObject({
    eventId: z.uuid(),
    type: eventType,
    time: instant,
    reason: note.optional(),
  })
  .refine((v) => v.type !== "failed" || !!v.reason);
export type Event = z.infer<typeof event>;
