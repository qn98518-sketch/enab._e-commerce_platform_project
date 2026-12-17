import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createPool } from "../src/database";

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
    ].includes(action)
  )
    throw new Error("Unknown database command");
  if (
    ["test", "seed", "access"].includes(action) &&
    process.env.DATABASE_TEST_ONLY !== "true"
  )
    throw new Error(
      "db:test/seed/access require DATABASE_TEST_ONLY=true and an isolated database",
    );
  const pool = createPool(action !== "check");
  const client = await pool.connect();
  try {
    if (action !== "check") {
      const names: Record<string, string> = {
        install: "install_2_1.sql",
        upgrade: "upgrade_2_0_to_2_1.sql",
        test: "check_2_1.sql",
        access: "local_access.sql",
        seed: "local_seed.sql",
        auth: "auth_access.sql",
        account: "account_features.sql",
        verification: "verification_features.sql",
        "verification-assignment": "verification_assignment.sql",
      };
      const file = resolve(__dirname, "../../../enab_GD1_v2.1", names[action]);
      await client.query(await readFile(file, "utf8"));
    }
    const result = await client.query(
      "SELECT version FROM enab.schema_version ORDER BY applied_at",
    );
    if (!result.rows.some((r) => r.version === "2.1"))
      throw new Error("Schema 2.1 missing");
    console.log("Database reachable. Schema 2.1 verified.");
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
