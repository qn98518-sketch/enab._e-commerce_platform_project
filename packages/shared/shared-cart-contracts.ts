import { z } from "zod";
import {
  commerceId,
  quantitySchema,
  type CartLine,
} from "./checkout-contracts";
export const sharedRevisionInput = z
  .object({ revision: z.number().int().nonnegative() })
  .strict();
export const sharedInviteInput = z
  .object({
    email: z
      .email("Email không hợp lệ.")
      .max(254)
      .transform((v) => v.trim().toLowerCase()),
    requestKey: commerceId,
  })
  .strict();
export const sharedAddInput = z
  .object({
    revision: z.number().int().nonnegative(),
    skuId: commerceId,
    quantity: quantitySchema,
  })
  .strict();
export const sharedChangeInput = z
  .object({
    revision: z.number().int().nonnegative(),
    quantity: quantitySchema,
  })
  .strict();
export const sharedEmptyInput = z.object({}).strict();
export type SharedStatus =
  | "pending"
  | "active"
  | "review"
  | "approved"
  | "revoked"
  | "expired"
  | "completed";
export type SharedRole = "owner" | "helper" | "invitee";
export type SharedSummary = {
  id: string;
  cartId: string;
  role: SharedRole;
  ownerName: string;
  email: string;
  status: SharedStatus;
  invitedAt: string;
  inviteUntil: string;
  expiresAt: string;
};
export type SharedCartSnapshot = SharedSummary & {
  revision: number;
  submittedRevision: number | null;
  approvedRevision: number | null;
  serverNow: string;
  lines: CartLine[];
  subtotal: number;
  noticeFailed?: boolean;
  completion: {
    checkoutId: string;
    confirmedBy: string;
    orderNumbers: string[];
  } | null;
};
export type SharedCartList = {
  items: SharedSummary[];
  serverNow: string;
  hasMore: boolean;
};
export function sharedCartStatus(
  v: {
    cartStatus: string;
    revokedAt: unknown;
    acceptedAt: unknown;
    inviteUntil: string;
    expiresAt: string;
    revision: number;
    approvedRevision: number | null;
    ownerActive?: boolean;
  },
  now: number,
): SharedStatus {
  if (v.cartStatus === "completed") return "completed";
  if (v.revokedAt || v.cartStatus === "revoked" || v.ownerActive === false)
    return "revoked";
  if (
    now >= Date.parse(v.expiresAt) ||
    (!v.acceptedAt && now >= Date.parse(v.inviteUntil))
  )
    return "expired";
  if (!v.acceptedAt) return "pending";
  if (v.cartStatus === "review")
    return v.approvedRevision === v.revision ? "approved" : "review";
  return "active";
}
