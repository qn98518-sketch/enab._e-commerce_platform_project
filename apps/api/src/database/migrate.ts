import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { localPool } from "./database";
async function run(): Promise<void> {
  const pool = localPool(true);
  try {
    const existing = await pool.query(
      "SELECT to_regclass('enab.account') AS account",
    );
    if (existing.rows[0]?.account)
      throw new Error("Refusing legacy migrations on the agreed enab schema");
    await migrate(drizzle(pool), { migrationsFolder: "./drizzle" });
  } finally {
    await pool.end();
  }
}
void run();
