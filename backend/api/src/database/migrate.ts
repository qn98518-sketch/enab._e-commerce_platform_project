import { resolve } from "node:path";
import { demoPool, requireDemoDatabase } from "./database";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";

async function main() {
  const pool = demoPool();
  try {
    await requireDemoDatabase(pool);
    await migrate(drizzle(pool), {
      migrationsFolder: resolve(process.cwd(), "migrations"),
    });
    console.log("Database migrations are up to date.");
  } finally {
    await pool.end();
  }
}
main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
