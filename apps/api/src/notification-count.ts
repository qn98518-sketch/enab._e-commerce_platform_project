import type { PoolClient } from "pg";

// Use the inbox snapshot when paging. Headers only need the current total.
export async function unreadNoticeCount(
  client: PoolClient,
  actor: string,
  through?: string,
): Promise<number> {
  const result = await client.query<{ n: number }>(
    `SELECT count(*)::int AS n FROM enab.notification
     WHERE recipient_id=$1 AND read_at IS NULL
       AND created_at<=coalesce($2::timestamptz, now())`,
    [actor, through ?? null],
  );
  return result.rows[0].n;
}
