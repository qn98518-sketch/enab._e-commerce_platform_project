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
    port: 55432,
    database: "enab_local",
    user: owner ? "enab_owner" : "enab_app",
    password: owner
      ? z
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
