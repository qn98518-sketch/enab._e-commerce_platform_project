import { z } from "zod";
import { note } from "../common/commerce";
import { page } from "../seller/contracts";
export { page };
export const messagePage = page
  .extend({
    after: z
      .string()
      .regex(/^(0|[1-9][0-9]{0,18})$/)
      .refine((value) => value.length < 19 || value <= "9223372036854775807")
      .describe(
        "Replay messages after this sequence. Start with 0 and keep the last sequence as text.",
      )
      .optional(),
  })
  .refine(({ after, offset }) => after === undefined || offset === 0);
export const claim = z.strictObject({
  id: z.uuid(),
  lineId: z.uuid(),
  quantity: z.int().positive().max(100000),
  reason: note,
  evidence: note.optional(),
});
export const answer = z.strictObject({
  response: note,
  dispute: z.boolean().default(false),
});
export const evidence = z.strictObject({ id: z.uuid(), evidence: note });
export const decision = z.strictObject({ approve: z.boolean(), reason: note });
export const message = z.strictObject({ id: z.uuid(), body: note });
export const template = message.extend({
  title: z.string().trim().min(1).max(80),
});
export const verification = z.strictObject({ eventId: z.uuid() });
