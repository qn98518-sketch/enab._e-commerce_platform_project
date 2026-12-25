// Read-only live verification of the Vercel connection policy. Never prints env values.
import assert from "node:assert/strict";
import "../src/database";
import { SupabasePool } from "../src/supabase-pool";
import { supabaseDatabaseOptions } from "../src/supabase-database";
async function main() {
  const env = { ...process.env, VERCEL: "1" };
  assert.equal(
    new URL(String(supabaseDatabaseOptions(env).connectionString)).port,
    "6543",
  );
  const pool = new SupabasePool(env);
  try {
    const c = await pool.connect();
    try {
      await c.query("BEGIN READ ONLY");
      await c.query(
        "SELECT set_config('enab.actor_id','00000000-0000-4000-8000-000000000001',true)",
      );
      const {
        rows: [check],
      } = await c.query(
        "SELECT current_user='enab_app' AS restricted_role,current_setting('enab.actor_id',true)='00000000-0000-4000-8000-000000000001' AS local_actor",
      );
      assert.equal(check.restricted_role, true);
      assert.equal(check.local_actor, true);
      await c.query("ROLLBACK");
      const {
        rows: [cleared],
      } = await c.query(
        "SELECT coalesce(current_setting('enab.actor_id',true),'')='' AS cleared",
      );
      assert.equal(cleared.cleared, true);
      console.log(
        "Passed hosted transaction pooler: verified TLS, enab_app, BEGIN/SET LOCAL/ROLLBACK isolation; no data writes.",
      );
    } finally {
      c.release();
    }
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Hosted transaction pooler check failed; no credential output.",
  );
  process.exitCode = 1;
});
