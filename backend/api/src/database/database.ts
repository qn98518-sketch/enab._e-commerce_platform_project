import { Injectable, OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { Pool } from "pg";

export function demoPool() {
  const url = process.env.DATABASE_URL;
  if (
    !url ||
    process.env.NODE_ENV !== "development" ||
    process.env.ENAB_DEMO_MODE !== "1"
  )
    throw new Error(
      "Set development mode, ENAB_DEMO_MODE=1 and a local DATABASE_URL",
    );
  const target = new URL(url);
  if (
    !["localhost", "127.0.0.1", "[::1]"].includes(target.hostname) ||
    target.search ||
    target.hash ||
    url === process.env.ENAB_DATABASE_URL
  )
    throw new Error(
      "Use a separate loopback demo database without connection options",
    );
  return new Pool({ connectionString: url });
}

export async function requireDemoDatabase(pool: Pool) {
  const result = await pool.query(
    "SELECT to_regnamespace('enab') IS NULL AS isolated",
  );
  if (!result.rows[0]?.isolated)
    throw new Error(
      "Demo mode cannot use a database containing the enab schema",
    );
}

@Injectable()
export class Database implements OnModuleInit, OnModuleDestroy {
  readonly pool = demoPool();
  async onModuleInit() {
    try {
      await requireDemoDatabase(this.pool);
    } catch (error) {
      await this.pool.end();
      throw error;
    }
  }
  async onModuleDestroy() {
    await this.pool.end();
  }
}
