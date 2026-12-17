import { config } from "dotenv";
import { resolve } from "node:path";
import { Pool } from "pg";
import { drizzle } from "drizzle-orm/node-postgres";

config({ path: resolve(__dirname, "../.env"), quiet: true });
config({ path: resolve(__dirname, "../../.env"), quiet: true });
config({ quiet: true });

export function createPool(admin = false) {
  const connectionString = admin
    ? process.env.DATABASE_ADMIN_URL
    : process.env.DATABASE_URL;
  if (!connectionString)
    throw new Error(
      admin ? "DATABASE_ADMIN_URL is required" : "DATABASE_URL is required",
    );
  const url = new URL(connectionString);
  if (!["postgres:", "postgresql:"].includes(url.protocol))
    throw new Error("Expected a PostgreSQL URL");
  // Keep certificate verification under our control, including when a provider URL has sslmode.
  for (const key of ["sslmode", "sslcert", "sslkey", "sslrootcert"])
    url.searchParams.delete(key);
  const tls = process.env.DATABASE_TLS !== "false";
  if (!tls && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) {
    throw new Error("Remote database connections require TLS");
  }
  return new Pool({
    connectionString: url.toString(),
    ssl: tls
      ? {
          rejectUnauthorized: true,
          ...(process.env.DATABASE_CA
            ? { ca: process.env.DATABASE_CA.replace(/\\n/g, "\n") }
            : {}),
        }
      : false,
    max: 5,
    connectionTimeoutMillis: 10000,
    idleTimeoutMillis: 30000,
    application_name: "enab-api",
  });
}

export function connectDatabase() {
  const pool = createPool();
  pool.on("error", () => console.error("Database connection interrupted"));
  return { pool, db: drizzle(pool) };
}
