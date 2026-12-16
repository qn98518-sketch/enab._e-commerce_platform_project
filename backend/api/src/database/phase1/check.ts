import { requireRuntime } from "./permissions";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { phase1Pool, usesLocalV2 } from "./connection";

async function check() {
  // pnpm runs this command with backend/api as its working directory.
  const pool = phase1Pool();
  const version = usesLocalV2(pool) ? "2.0" : "2.1";
  const sql = readFileSync(
    resolve(
      process.cwd(),
      "../database/phase1/contract",
      version === "2.0" ? "verify-2.0.sql" : "verify.sql",
    ),
    "utf8",
  );

  try {
    const client = await pool.connect();
    try {
      await requireRuntime(client, version);
      await client.query(sql);
      console.log(
        "Phase 1 v" +
          version +
          " metadata and runtime privilege checks passed.",
      );
    } finally {
      client.release(true);
    }
  } finally {
    await pool.end();
  }
}
void check().catch(() => {
  console.error(
    "Phase 1 check failed. Verify the server connection, TLS, runtime role, version and schema contract. No migrations were run.",
  );
  process.exitCode = 1;
});
