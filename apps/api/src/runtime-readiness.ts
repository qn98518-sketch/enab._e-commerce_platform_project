import type { Pool } from "pg";

// Auth sessions and business data must share the configured Supabase database.
// A schema_version row alone cannot prove that login can complete.
export async function requireAuthDatabase(pool: Pick<Pool, "query">) {
  const result = await pool.query(`WITH required(signature) AS (VALUES
    ('enab.bind_auth_account(text,text,text,text)'),
    ('enab.auth_session_deadline(uuid,uuid)'))
    SELECT signature FROM required WHERE to_regprocedure(signature) IS NULL
      OR NOT coalesce(has_function_privilege(current_user,to_regprocedure(signature),'EXECUTE'),false)`);
  if (result.rows.length)
    throw new Error(
      "Auth database is not ready. Use the database of the configured Supabase Auth project and apply auth_access.sql/auth_session_lifetime.sql.",
    );
}
