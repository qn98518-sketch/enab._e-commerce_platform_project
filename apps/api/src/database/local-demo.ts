import { localPool } from "./database";
import { scenario, seed } from "./demo";
async function run(): Promise<void> {
  const pool = localPool(true);
  try {
    const fixture = scenario();
    await seed(pool, fixture);
    console.log(JSON.stringify(fixture, null, 2));
  } finally {
    await pool.end();
  }
}
void run();
