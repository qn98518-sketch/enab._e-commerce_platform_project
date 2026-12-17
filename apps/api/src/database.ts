import { config } from "dotenv";
import { resolve } from "node:path";
import { drizzle } from "drizzle-orm/node-postgres";
import { SupabasePool } from "./supabase-pool";

config({ path: resolve(__dirname, "../.env"), quiet: true });
config({ path: resolve(__dirname, "../../.env"), quiet: true });
config({ quiet: true });

export function createPool(admin = false) {
  return new SupabasePool(process.env, admin);
}

export function connectDatabase() {
  const pool = createPool();
  pool.on("error", () => console.error("Database connection interrupted"));
  return { pool, db: drizzle(pool) };
}
