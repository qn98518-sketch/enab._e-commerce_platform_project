import { createHmac, timingSafeEqual } from "node:crypto";
import {
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { z } from "zod";

const reference = z.string().regex(/^[a-zA-Z0-9._:-]{1,80}$/);
export const capture = z.strictObject({
  eventId: z.uuid(),
  orderId: z.uuid(),
  orderReference: reference,
  providerReference: reference,
  amount: z.number().int().positive(),
  currency: z.literal("VND"),
  signedAt: z.iso.datetime(),
});
export type Capture = z.infer<typeof capture>;

export const timeout = z.strictObject({ attemptId: z.uuid() });

export function captureSignature(event: Capture, key: Buffer): string {
  return createHmac("sha256", key)
    .update(
      JSON.stringify([
        "enab.local.capture.v1",
        event.eventId,
        event.orderId,
        event.orderReference,
        event.providerReference,
        event.amount,
        event.currency,
        event.signedAt,
      ]),
    )
    .digest("hex");
}

export function verifyCapture(event: Capture, signature?: string) {
  const key = process.env.ENAB_PARTNER_KEY;
  if (!key || !/^[0-9a-f]{64}$/i.test(key))
    throw new ServiceUnavailableException();
  if (
    !signature ||
    !/^[0-9a-f]{64}$/i.test(signature) ||
    Math.abs(Date.now() - Date.parse(event.signedAt)) > 300_000 ||
    !timingSafeEqual(
      Buffer.from(signature, "hex"),
      Buffer.from(captureSignature(event, Buffer.from(key, "hex")), "hex"),
    )
  )
    throw new UnauthorizedException();
}
