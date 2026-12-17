import { saveCredentials } from "../security/local-credentials";
import { localPool } from "./database";
import { scenario, seed } from "./demo";
async function run(): Promise<void> {
  const pool = localPool(true);
  try {
    const fixture = scenario();
    await seed(pool, fixture);
    saveCredentials(fixture);
  } finally {
    await pool.end();
  }
}
void run();
