import { ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
export async function portalCommand<T>(
  c: PoolClient,
  table:
    | "admin_command"
    | "admin_workflow_command"
    | "academy_command"
    | "b2b_command"
    | "community_command"
    | "cms_command",
  actor: string,
  key: string,
  input: unknown,
  work: () => Promise<T>,
): Promise<T> {
  await c.query(`SELECT pg_advisory_xact_lock(hashtextextended($1,0))`, [
    actor + ":" + table + ":" + key,
  ]);
  const old = (
    await c.query(
      `SELECT result,input=$3::jsonb AS same FROM enab.${table} WHERE actor_id=$1 AND request_key=$2`,
      [actor, key, JSON.stringify(input)],
    )
  ).rows[0];
  if (old) {
    if (!old.same)
      throw new ConflictException("Khóa gửi lại đã dùng cho nội dung khác.");
    return old.result as T;
  }
  const result = await work();
  await c.query(
    `INSERT INTO enab.${table}(actor_id,request_key,input,result) VALUES($1,$2,$3,$4)`,
    [actor, key, JSON.stringify(input), JSON.stringify(result)],
  );
  return result;
}
