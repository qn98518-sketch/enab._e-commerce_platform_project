import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import type { Pool } from "pg";
// Kept only so historical modules remain type-checkable. Never constructs a pool.
export function localPool(_owner = false): Pool {
  throw new Error(
    "Local database connections are retired. Use the configured Supabase API.",
  );
}
@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool = localPool();
  readonly db = drizzle(this.pool);
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
