import { randomBytes } from "node:crypto";
import { Pool } from "pg";
import { z } from "zod";
import { hashToken } from "../auth/session.service";
import { localPool } from "../database/database";

const roles = [
  "owner",
  "buyer",
  "other",
  "operations",
  "carrier",
  "finance",
] as const;
type Role = (typeof roles)[number];
type Accounts = Record<Role, { id: string; token: string }>;
type Resources = {
  storeId: string;
  orderId: string;
  cancelled: string;
  lineId: string;
  skuId: string;
  product: string;
};

// Local operator command only. Never expose session issuance through HTTP.
export async function refresh(pool: Pool, storeId: string) {
  z.uuid().parse(storeId);
  const tx = await pool.connect();
  try {
    await tx.query("begin");
    // The original demo creates all six accounts in a single transaction.
    // Compare the exact transaction timestamp in PostgreSQL, without JS rounding.
    const group = await tx.query<{ id: string; role: Role; valid: boolean }>(
      `
      select a.id, a.display_name as role,
        (a.status='active' and a.email_verified_at is not null
         and a.auth_subject='local:'||a.id::text
         and a.email=a.id::text||'@example.test' and u.verified_email=a.email
         and (a.display_name='owner')=(a.id=s.owner_id)
         and u.support_agent=(a.display_name='operations')
         and case when a.display_name in ('operations','carrier','finance')
                  then op.kind=a.display_name else op.kind is null end) as valid
      from enab.shop s join enab.account o on o.id=s.owner_id
      join enab.account a on a.created_at=o.created_at
      join public.users u on u.id=a.id
      left join public.local_operators op on op.user_id=a.id
      where s.id=$1 and s.status='active' for share of a,s,u`,
      [storeId],
    );
    if (
      group.rows.length !== roles.length ||
      group.rows.some((r) => !r.valid) ||
      roles.some((role) => !group.rows.some((r) => r.role === role))
    ) {
      throw new Error("Invalid or ambiguous demo group");
    }
    const accounts = {} as Accounts;
    for (const { id, role } of group.rows) {
      accounts[role] = { id, token: randomBytes(32).toString("hex") };
    }
    const resources = await tx.query<Resources>(
      `
      select o.shop_id "storeId",o.id "orderId",c.id cancelled,i.id "lineId",
             i.sku_id "skuId",k.product_id product
      from enab.sales_order o
      join enab.sales_order c on c.buyer_id=o.buyer_id and c.shop_id=o.shop_id
      join enab.order_item i on i.order_id=o.id
      join enab.sku k on k.id=i.sku_id and k.legacy_id='bag-'||k.id::text
      where o.shop_id=$1 and o.buyer_id=$2 and o.request_key='local'
        and c.request_key='cancel' and c.status='cancelled'`,
      [storeId, accounts.buyer.id],
    );
    if (resources.rows.length !== 1) throw new Error("Missing demo orders");
    for (const { id, token } of Object.values(accounts)) {
      await tx.query(
        `insert into public.local_sessions(digest,user_id,expires_at)
        values($1,$2,now()+interval '1 hour')`,
        [hashToken(token), id],
      );
    }
    await tx.query("commit");
    return { ...accounts, ...resources.rows[0]! };
  } catch (error) {
    await tx.query("rollback");
    throw error;
  } finally {
    tx.release();
  }
}

async function main() {
  const [flag, id, ...extra] = process.argv.slice(2);
  if (
    flag !== "--store" ||
    !id ||
    extra.length ||
    !z.uuid().safeParse(id).success
  ) {
    console.error("Usage: pnpm.cmd shared:refresh --store <demo-shop-uuid>");
    process.exitCode = 1;
    return;
  }
  const pool = localPool(true);
  try {
    console.log(JSON.stringify(await refresh(pool, id)));
  } finally {
    await pool.end();
  }
}
if (require.main === module)
  void main().catch(() => {
    console.error(
      "Refresh failed. Check local PostgreSQL and the active shared demo shop ID.",
    );
    process.exitCode = 1;
  });
