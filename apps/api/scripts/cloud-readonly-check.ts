import assert from "node:assert/strict";
import { createPool } from "../src/database";
import { requireRuntimeDatabase } from "../src/runtime-readiness";
let stage = "connection/readiness";
async function main() {
  const pool = createPool();
  try {
    await requireRuntimeDatabase(pool);
    stage = "runtime role";
    const {
      rows: [role],
    } = await pool.query(
      `SELECT NOT (rolsuper OR rolbypassrls OR rolcreaterole OR rolcreatedb) AS restricted FROM pg_roles WHERE rolname=current_user`,
    );
    assert.equal(role.restricted, true, "Runtime role must be restricted");
    stage = "schema/column permissions";
    const {
      rows: [permissions],
    } = await pool.query(`SELECT
   NOT has_schema_privilege('anon','enab','USAGE') AS anon_blocked,
   NOT has_schema_privilege('authenticated','enab','USAGE') AS browser_blocked,
   NOT has_schema_privilege(current_user,'enab','CREATE') AS ddl_blocked,
   NOT has_column_privilege(current_user,'enab.account','email','UPDATE') AS email_readonly,
   NOT has_column_privilege(current_user,'enab.sku','stock','UPDATE') AS stock_protected`);
    for (const [name, value] of Object.entries(permissions))
      assert.equal(value, true, name);
    stage = "public claim contract";
    const {
      rows: [claims],
    } =
      await pool.query(`SELECT count(*)::int AS invalid FROM enab.visible_claim v JOIN enab.claim c ON c.id=v.id
   WHERE c.status<>'approved' OR c.consent_at IS NULL OR c.withdrawn_at IS NOT NULL OR c.valid_until<=statement_timestamp()
    OR ((c.kind='made')<>(c.sku_id IS NOT NULL))`);
    assert.equal(claims.invalid, 0);
    console.log(
      "Passed Supabase readonly audit: Auth/business readiness, restricted runtime role, private schema, readonly email, protected stock and valid public claims.",
    );
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  const code = (error as {code?:unknown})?.code;
  console.error(
    "Supabase readonly audit failed at " + stage + ":",
    error instanceof assert.AssertionError
      ? error.message
      : error instanceof Error && /timeout|timed out/i.test(error.message)
        ? "Database connection timed out."
      : "Check schema/configuration/permissions.",
    typeof code === "string" && /^[A-Z0-9_]{2,50}$/.test(code) ? code : "",
  );
  process.exitCode = 1;
});
