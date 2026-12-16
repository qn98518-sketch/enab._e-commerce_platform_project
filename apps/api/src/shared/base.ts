import {
  Inject,
  Injectable,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { Database } from "../database/database";
import { Tx, Context } from "../seller/audit";
import { one, rows, requireState, operator } from "../common/commerce";
import { AuthRequest } from "../auth/auth.guard";
export { sql, z, one, rows, requireState, operator };
export type { Tx, Context, AuthRequest };
export type { Row } from "../common/commerce";
export type { Page } from "../seller/contracts";

export type Permission =
  | "order.fulfill"
  | "draft.delegate"
  | "catalog.edit"
  | "return.respond"
  | "inbox.reply"
  | "finance.read"
  | "expense.manage"
  | "voucher.shop"
  | "shop.edit";
export async function shop(
  tx: Tx,
  ctx: Context,
  permission: Permission,
  requested?: string,
): Promise<string> {
  const target =
    requested ??
    ("headers" in ctx ? (ctx as AuthRequest).headers["x-store-id"] : undefined);
  if (target !== undefined && !z.uuid().safeParse(target).success)
    throw new ForbiddenException();
  const found = await rows<{ id: string }>(
    tx,
    sql`select id from shop where ${target ? sql`id=${target} and` : sql.empty()} enab.has_permission(${ctx.actor.userId},${permission},id) limit 2`,
  );
  if (found.length !== 1 || !found[0]) throw new ForbiddenException();
  return found[0].id;
}
export async function log(
  tx: Tx,
  c: Context,
  entity: string,
  id: string,
  action: string,
  fields: string[] = [],
  reason?: string,
): Promise<void> {
  await tx.execute(sql`insert into audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,changed_fields,reason,actor_kind)
 values(${c.actor.userId},${action},${entity},${id},${c.requestId},'ok',array(select jsonb_array_elements_text(${JSON.stringify(fields)}::jsonb)),${reason ?? null},'account')`);
}
export async function notify(
  tx: Tx,
  s: string,
  kind: string,
  target: string,
  key: string,
): Promise<void> {
  await tx.execute(
    sql`insert into notification(recipient_id,event_key,body) select owner_id,${s + ":" + kind + ":" + key},jsonb_build_object('kind',${kind}::text,'target',${target}::text,'store',id)::text from shop where id=${s} on conflict do nothing`,
  );
}
export async function backend(tx: Tx): Promise<void> {
  await tx.execute(
    sql`select set_config('enab.actor_id','',true),set_config('enab.event_source','backend',true)`,
  );
}
@Injectable()
export class SharedDb {
  constructor(@Inject(Database) private readonly database: Database) {}
  async run<T>(ctx: Context | string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    const user = typeof ctx === "string" ? ctx : ctx.actor.userId;
    try {
      return await this.database.db.transaction(async (tx) => {
        await tx.execute(
          sql`set local search_path=pg_catalog,enab,cuog,public`,
        );
        await tx.execute(
          sql`select set_config('enab.actor_id',${user},true),set_config('enab.event_source','api',true)`,
        );
        await one(
          tx,
          sql`select id from enab.account where id=${user} and status='active'`,
        );
        return fn(tx);
      });
    } catch (error) {
      const code = (error as { cause?: { code?: string } }).cause?.code;
      if (code === "P0002") throw new ForbiddenException();
      if (
        code &&
        [
          "23505",
          "23514",
          "23503",
          "P0001",
          "40001",
          "40P01",
          "22003",
        ].includes(code)
      )
        throw new ConflictException();
      throw error;
    }
  }
}
