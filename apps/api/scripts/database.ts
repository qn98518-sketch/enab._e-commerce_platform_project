import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createPool } from "../src/database";
import { requireRuntimeDatabase } from "../src/runtime-readiness";

async function main() {
  const action = process.argv[2] ?? "check";
  if (
    ![
      "check",
      "install",
      "upgrade",
      "test",
      "access",
      "seed",
      "auth",
      "account",
      "verification",
      "verification-assignment",
      "inbox",
    ].includes(action)
  )
    throw new Error("Unknown database command");
  if (["test", "seed", "access"].includes(action))
    throw new Error(
      "Local fixture commands are retired. Use db:check against Supabase.",
    );
  const pool = createPool(action !== "check");
  const client = await pool.connect();
  try {
    if (action !== "check") {
      const names: Record<string, string> = {
        install: "install_2_1.sql",
        upgrade: "upgrade_2_0_to_2_1.sql",
        auth: "auth_access.sql",
        account: "account_features.sql",
        verification: "verification_features.sql",
        "verification-assignment": "verification_assignment.sql",
        inbox: "inbox_features.sql",
      };
      const file = resolve(__dirname, "../../../enab_GD1_v2.1", names[action]);
      await client.query(await readFile(file, "utf8"));
    }
    const result = await client.query(
      "SELECT version FROM enab.schema_version ORDER BY applied_at",
    );
    if (!result.rows.some((r) => r.version === "2.1"))
      throw new Error("Schema 2.1 missing");
    await requireRuntimeDatabase(pool);
    console.log("Supabase reachable. Schema 2.1 and Auth readiness verified.");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
    await pool.end();
  }
}
main().catch((error: unknown) => {
  // Do not print raw driver errors or connection URLs containing credentials.
  console.error(
    "Database command failed.",
    error instanceof Error &&
      /^(DATABASE_|Unknown|Expected|Remote|db:test|Schema)/.test(error.message)
      ? error.message
      : "Check connectivity, credentials, permissions and schema state.",
  );
  process.exit(1);
});
