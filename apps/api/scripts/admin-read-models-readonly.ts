// Parse/authorize static read projections only. LIMIT 0 never reads private result rows.
import { adminQueueSpecs, caseQueueSpecs } from "../src/admin/queues";
import { createPool } from "../src/database";
import { adminTables } from "../src/admin/tables";
import { sourceTables } from "../src/admin/source-tables";
async function main() {
  const pool = createPool(),
    c = await pool.connect(),
    passed: string[] = [],
    pending: string[] = [],
    failures: { screen: string; code: string }[] = [];
  try {
    await c.query("BEGIN READ ONLY");
    const staged = (
      await c.query("SELECT to_regclass('enab.admin_case') AS ready")
    ).rows[0]?.ready;
    for (const [screen, t] of Object.entries({
      ...adminTables,
      ...sourceTables,
    })) {
      if (
        !staged &&
        /enab\.(admin_case|admin_visit|community_restriction|external_event)\b/.test(
          t.select,
        )
      ) {
        pending.push(screen);
        continue;
      }
      await c.query("SAVEPOINT model_check");
      try {
        const fields = new Set([
          t.key,
          ...t.search,
          ...t.columns.map(([key]) => t.derivedFrom?.[key] ?? key),
        ]);
        if (t.reference) fields.add(t.reference);
        if (t.newest) fields.add(t.newest);
        await c.query(
          `SELECT ${[...fields].map((k) => 'v."' + k + '"').join(",")} FROM (${t.select}) v LIMIT 0`,
        );
        passed.push(screen);
        await c.query("RELEASE SAVEPOINT model_check");
      } catch (e) {
        await c.query("ROLLBACK TO SAVEPOINT model_check");
        await c.query("RELEASE SAVEPOINT model_check");
        const code = String((e as { code?: string }).code ?? "unknown");
        if (code === "42P01" && /enab\.(academy|community|b2b)_/.test(t.select))
          pending.push(screen);
        else failures.push({ screen, code });
      }
    }
    const queues = [...adminQueueSpecs(), ...(staged ? caseQueueSpecs() : [])];
    const query = queues.map(([, , , q]) => q).join(" UNION ALL ");
    await c.query(`SELECT * FROM (${query}) queue_check LIMIT 0`, [
      "00000000-0000-4000-8000-000000000001",
    ]);
    await c.query("ROLLBACK");
    console.log(
      JSON.stringify({
        mode: "read-only LIMIT 0; schema/projection validation only",
        passed: passed.length,
        queues: queues.length,
        awaitingMigrations: pending.length,
        failures,
        pendingScreens: pending,
      }),
    );
    if (failures.length) process.exitCode = 1;
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(
    "Admin read-model metadata check unavailable",
    e.code,
    e.position,
  );
  process.exitCode = 1;
});
