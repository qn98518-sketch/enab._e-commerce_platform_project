import { ForbiddenException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { portalCommand } from "../admin/command";

export async function communityCommand<T>(
  c: PoolClient,
  actor: string,
  key: string,
  input: Record<string, unknown>,
  work: () => Promise<T>,
) {
  // Share the lock with other writes. An operator takes it exclusively when
  // changing access so a pending write cannot race a restriction.
  if (!(input.method === "create" && input.kind === "appeal")) {
    await c.query(
      "SELECT pg_advisory_xact_lock_shared(hashtextextended($1,0))",
      ["community-access:" + actor],
    );
    if (
      (
        await c.query(
          "SELECT to_regclass('enab.community_restriction') AS ready",
        )
      ).rows[0]?.ready &&
      (
        await c.query(
          "SELECT 1 FROM enab.community_restriction WHERE account_id=$1 AND blocked",
          [actor],
        )
      ).rowCount
    )
      throw new ForbiddenException(
        "Tài khoản đang bị hạn chế hoạt động Community. Liên hệ hỗ trợ để xem xét lại.",
      );
  }
  return portalCommand(c, "community_command", actor, key, input, work);
}
