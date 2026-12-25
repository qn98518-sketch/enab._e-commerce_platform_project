import "dotenv/config";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { phase1Pool } from "./connection";

async function check() {
  // pnpm runs this command with apps/api as its working directory.
  const sql = readFileSync(
    resolve(process.cwd(), "../../database/phase1/contract/verify.sql"),
    "utf8",
  );
  const pool = phase1Pool();
  try {
    const client = await pool.connect();
    try {
      const role = await client.query(`
        SELECT NOT (r.rolsuper OR r.rolbypassrls OR r.rolcreaterole OR r.rolcreatedb)
        AND NOT has_schema_privilege(current_user, 'enab', 'CREATE')
        AND NOT has_table_privilege(current_user, 'enab.sku', 'UPDATE')
        AND NOT has_column_privilege(current_user, 'enab.sku', 'held', 'UPDATE')
        AND NOT has_column_privilege(current_user, 'enab.sku', 'stock', 'UPDATE')
        AND has_function_privilege(current_user, 'enab.place_order(text,jsonb,timestamptz)', 'EXECUTE') AS safe
        FROM pg_roles r WHERE rolname=current_user`);
      if (role.rows[0]?.safe !== true) throw new Error("unsafe role");
      await client.query(sql);
      const latest = await client.query(
        "SELECT version FROM enab.schema_version ORDER BY applied_at DESC LIMIT 1",
      );
      if (latest.rows[0]?.version !== "2.1")
        throw new Error("unexpected version");
      console.log("Phase 1 v2.1 metadata and runtime privilege checks passed.");
    } finally {
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}
void check().catch(() => {
  console.error(
    "Phase 1 check failed. Verify the server connection, TLS, runtime role, version and schema contract. No migrations were run.",
  );
  process.exitCode = 1;
});
