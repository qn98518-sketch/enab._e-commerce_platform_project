import type { Pool } from "pg";
// Historical adapter; cannot open an alternate database connection.
export function phase1Pool(_env: NodeJS.ProcessEnv = process.env): Pool {
  throw new Error(
    "The alternate Phase 1 connector is retired. Use the configured Supabase API.",
  );
}
