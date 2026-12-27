// Read-only schema inventory; never prints credentials or private row values.
import { createPool } from "../src/database";
async function main() {
  const pool = createPool();
  try {
    const r = await pool.query(
      `SELECT table_name,string_agg(column_name,',' ORDER BY ordinal_position) AS columns FROM information_schema.columns WHERE table_schema='enab' AND table_name=ANY($1::text[]) GROUP BY table_name ORDER BY table_name`,
      [
        [
          "shop_role",
          "content_product",
          "account",
          "shop",
          "application",
          "product",
          "listing",
          "sku",
          "stock",
          "inventory",
          "sales_order",
          "order_item",
          "audit_event",
          "roles",
          "permissions",
          "role_permissions",
          "account_roles",
          "role_history",
          "notification",
          "claim",
          "ticket",
          "manual_finance_proof",
          "category",
          "review",
          "return_case",
          "refund",
          "payment",
          "payout_account",
          "inventory_event",
          "shipment",
          "shipment_event",
          "content",
          "voucher",
          "consent",
          "draft_grant",
          "external_event",
          "outbox",
          "workspace_file",
        ],
      ],
    );
    console.log(
      JSON.stringify({
        tables: r.rows,
        checks: (
          await pool.query(
            `SELECT c.relname AS table_name,k.conname,pg_get_constraintdef(k.oid) AS definition FROM pg_constraint k JOIN pg_class c ON c.oid=k.conrelid JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='enab' AND c.relname=ANY($1::text[]) AND k.contype='c' ORDER BY c.relname,k.conname`,
            [["content", "inventory_event", "review"]],
          )
        ).rows,
        contentSecurity: (
          await pool.query(
            `SELECT c.relrowsecurity AS rls,c.relforcerowsecurity AS force_rls FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='enab' AND c.relname='content'`,
          )
        ).rows,
        contentPolicies: (
          await pool.query(
            `SELECT policyname,cmd,qual,with_check FROM pg_policies WHERE schemaname='enab' AND tablename='content'`,
          )
        ).rows,
        adminConnectionConfigured: !!process.env.DATABASE_ADMIN_URL,
      }),
    );
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error("Admin schema read-only inventory unavailable");
  process.exitCode = 1;
});
