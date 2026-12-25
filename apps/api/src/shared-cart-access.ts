import {
  ConflictException,
  ForbiddenException,
  NotFoundException,
} from "@nestjs/common";
import type { PoolClient } from "pg";
import {
  sharedCartStatus,
  type SharedRole,
  type SharedSummary,
} from "@enab/shared/shared-cart";
export type SharedRow = {
  id: string;
  cart_id: string;
  owner_id: string;
  email: string;
  helper_id: string | null;
  invited_at: Date;
  invite_until: Date;
  expires_at: Date;
  accepted_at: Date | null;
  revoked_at: Date | null;
  owner_name: string;
  owner_status: string;
  cart_status: string;
  revision: number;
  submitted_revision: number | null;
  approved_revision: number | null;
  completed_checkout_id: string | null;
  completed_by: string | null;
  now: Date;
};
export const sharedSelect = `SELECT i.*,c.status AS cart_status,c.revision,c.submitted_revision,c.approved_revision,c.completed_checkout_id,c.completed_by,
 a.display_name AS owner_name,a.status AS owner_status,clock_timestamp() AS now
 FROM enab.cart_invite i JOIN enab.cart c ON c.id=i.cart_id AND c.owner_id=i.owner_id AND c.kind='shared'
 JOIN enab.account a ON a.id=c.owner_id`;
export const sharedVisible = `(i.owner_id=$2 OR i.helper_id=$2 OR (i.accepted_at IS NULL AND lower(i.email)=(SELECT lower(me.email) FROM enab.account me WHERE me.id=$2 AND me.status='active' AND me.email_verified_at IS NOT NULL)))`;
export function sharedConflict(code: string, message: string) {
  return new ConflictException({ code, message });
}
export function sharedSummary(v: SharedRow, actor: string): SharedSummary {
  const role: SharedRole =
    v.owner_id === actor
      ? "owner"
      : v.helper_id === actor
        ? "helper"
        : "invitee";
  return {
    id: v.id,
    cartId: v.cart_id,
    role,
    ownerName: v.owner_name,
    email: v.email,
    status: sharedCartStatus(
      {
        cartStatus: v.cart_status,
        revokedAt: v.revoked_at,
        acceptedAt: v.accepted_at,
        inviteUntil: v.invite_until.toISOString(),
        expiresAt: v.expires_at.toISOString(),
        revision: v.revision,
        approvedRevision: v.approved_revision,
        ownerActive: v.owner_status === "active",
      },
      v.now.getTime(),
    ),
    invitedAt: v.invited_at.toISOString(),
    inviteUntil: v.invite_until.toISOString(),
    expiresAt: v.expires_at.toISOString(),
  };
}
export async function sharedRow(
  c: PoolClient,
  actor: string,
  id: string,
  lock = true,
) {
  const row = (
    await c.query<SharedRow>(
      sharedSelect +
        ` WHERE i.id=$1 AND ${sharedVisible}` +
        (lock ? " FOR UPDATE OF c,i" : ""),
      [id, actor],
    )
  ).rows[0];
  if (!row)
    throw new NotFoundException(
      "Không tìm thấy lời mời hoặc bạn không có quyền truy cập.",
    );
  return row;
}
export function requireSharedRevision(row: SharedRow, revision: number) {
  if (row.revision !== revision)
    throw sharedConflict(
      "SHARED_CHANGED",
      "Giỏ đã đổi ở phiên khác. Tải phiên bản mới và kiểm tra lại trước khi tiếp tục.",
    );
}
export function requireSharedOwner(row: SharedRow, actor: string) {
  if (row.owner_id !== actor)
    throw new ForbiddenException("Chỉ chủ giỏ được thực hiện thao tác này.");
}
export async function approvedSharedCart(
  c: PoolClient,
  actor: string,
  id: string,
  revision: number,
) {
  const row = await sharedRow(c, actor, id);
  requireSharedOwner(row, actor);
  requireSharedRevision(row, revision);
  if (
    sharedSummary(row, actor).status !== "approved" ||
    row.submitted_revision !== row.revision
  )
    throw sharedConflict(
      "SHARED_REVIEW_REQUIRED",
      "Giỏ chia sẻ chưa được duyệt đúng phiên bản hoặc quyền hỗ trợ đã hết. Quay lại giỏ chia sẻ để kiểm tra.",
    );
  return row;
}
