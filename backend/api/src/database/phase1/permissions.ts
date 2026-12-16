import type { PoolClient } from "pg";
import { ForbiddenException } from "@nestjs/common";

// Check the effective login on the same connection that performs the work.
// Reject membership in an owner role even if the role is NOINHERIT.
export async function requireRuntime(
  db: PoolClient,
  version: "2.0" | "2.1" = "2.1",
) {
  const result = await db.query(
    `
    SELECT current_user = session_user
      AND NOT EXISTS (
        SELECT FROM pg_roles r WHERE pg_has_role(current_user,r.oid,'MEMBER')
        AND (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb OR r.rolreplication))
      AND NOT pg_has_role(current_user,d.datdba,'MEMBER')
      AND NOT pg_has_role(current_user,n.nspowner,'MEMBER')
      AND NOT EXISTS (SELECT FROM pg_class c WHERE c.relnamespace=n.oid
        AND pg_has_role(current_user,c.relowner,'MEMBER'))
      AND NOT EXISTS (SELECT FROM pg_proc p WHERE p.pronamespace=n.oid
        AND pg_has_role(current_user,p.proowner,'MEMBER'))
      AND NOT has_schema_privilege(current_user,n.oid,'CREATE')
      AND NOT has_column_privilege(current_user,'enab.sku','held','UPDATE')
      AND NOT has_column_privilege(current_user,'enab.sku','stock','UPDATE')
      AND to_regclass('public.product_drafts') IS NULL
      AND (SELECT version FROM enab.schema_version ORDER BY applied_at DESC LIMIT 1)=$1
      AS safe
    FROM pg_database d CROSS JOIN pg_namespace n
    WHERE d.datname=current_database() AND n.nspname='enab'`,
    [version],
  );
  if (result.rows[0]?.safe !== true)
    throw new ForbiddenException(
      "A restricted Phase 1 runtime login is required",
    );
}
