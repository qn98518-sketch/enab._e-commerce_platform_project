import { Injectable, OnModuleDestroy } from "@nestjs/common";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { parse } from "dotenv";
import { readFileSync } from "node:fs";
import { z } from "zod";
import { settings } from "../config";
export function localPool(owner = false): Pool {
  const config = settings();
  return new Pool({
    host: "127.0.0.1",
    port:
      config.NODE_ENV === "test" && process.env.ENAB_FRESH_DB === "1"
        ? 55439
        : 55432,
    database: "enab_local",
    user: owner ? "enab_owner" : "enab_app",
    password: owner
      ? config.NODE_ENV === "test" && process.env.ENAB_FRESH_DB === "1"
        ? z.string().min(32).parse(process.env.POSTGRES_PASSWORD)
        : z
            .string()
            .min(32)
            .parse(parse(readFileSync(".env")).PG_PASSWORD)
      : config.API_PASSWORD,
    max: 5,
    connectionTimeoutMillis: 3000,
    statement_timeout: 5000,
  });
}
@Injectable()
export class Database implements OnModuleDestroy {
  private readonly pool = localPool();
  readonly db = drizzle(this.pool);
  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }
}
