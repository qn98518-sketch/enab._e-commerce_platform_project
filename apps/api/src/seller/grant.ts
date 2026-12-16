import { delegations } from "../database/schema";
export type Grant = typeof delegations.$inferSelect;
export type Action =
  | "draft.read"
  | "draft.edit"
  | "draft.submit"
  | "draft.publish"
  | "draft.complete"
  | "delegation.create"
  | "orders.read"
  | "finance.read"
  | "payout.update";
export function permits(scope: Grant["permission"], action: Action): boolean {
  return (
    action === "draft.read" || (scope === "edit" && action === "draft.edit")
  );
}
export type State = "pending" | "active" | "expired" | "revoked" | "completed";
export function state(
  g: Pick<
    Grant,
    "revokedAt" | "completedAt" | "acceptedAt" | "inviteUntil" | "expiresAt"
  >,
  now = Date.now(),
): State {
  if (g.revokedAt) return "revoked";
  if (g.completedAt) return "completed";
  if (!g.acceptedAt)
    return g.inviteUntil.getTime() > now ? "pending" : "expired";
  return g.expiresAt && g.expiresAt.getTime() > now ? "active" : "expired";
}
export type Summary = Omit<Grant, "tokenHash"> & { status: State };
export function summary(g: Grant): Summary {
  const { tokenHash, ...safe } = g;
  void tokenHash;
  return { ...safe, status: state(g) };
}
