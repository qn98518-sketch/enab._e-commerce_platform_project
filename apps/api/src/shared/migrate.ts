import { localPool } from "../database/database";
import { install } from "./install";
async function main(): Promise<void> {
  const pool = localPool(true);
  try {
    const client = await pool.connect();
    try {
      const verify = process.argv.includes("--verify");
      await install(client, verify);
      console.log(
        verify
          ? "Verified v1 upgrade and v2 fresh installation, including legacy voucher"
          : "Shared schema 2.1-cuog.1 ready",
      );
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}
void main().catch((e) => {
  console.error(e.message, e.where ?? "");
  process.exitCode = 1;
});
