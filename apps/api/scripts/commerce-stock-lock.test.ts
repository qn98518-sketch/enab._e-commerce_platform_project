// Verify exclusive stock writes with two real DB connections; both transactions roll back.
import assert from "node:assert/strict";
import { createPool } from "../src/database";

async function main() {
  const pool = createPool(),
    first = await pool.connect(),
    second = await pool.connect();
  try {
    await first.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await second.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await first.query("SET LOCAL lock_timeout='2s'");
    await second.query("SET LOCAL lock_timeout='1s'");
    await first.query("SET LOCAL statement_timeout='10s'");
    await second.query("SET LOCAL statement_timeout='10s'");
    const candidate = (
      await first.query(
        "SELECT id FROM enab.catalog WHERE available>=2 ORDER BY id LIMIT 1",
      )
    ).rows[0];
    assert.ok(candidate, "An existing public SKU is required");
    // Manufacture a last-unit condition visible only inside the rollback fixture.
    await first.query("UPDATE enab.sku SET held=stock-1 WHERE id=$1", [
      candidate.id,
    ]);
    const claimed = await first.query(
      "UPDATE enab.sku SET held=held+1 WHERE id=$1 AND stock-held>=1 RETURNING stock-held AS available",
      [candidate.id],
    );
    assert.equal(claimed.rowCount, 1);
    assert.equal(claimed.rows[0].available, 0);
    await assert.rejects(
      second.query(
        "UPDATE enab.sku SET held=held+1 WHERE id=$1 AND stock-held>=1 RETURNING id",
        [candidate.id],
      ),
      (e: unknown) => (e as { code?: string }).code === "55P03",
    );
    console.log(
      "Supabase stock lock passed: first transaction claims last-unit fixture, second writer cannot pass its row lock; both rolled back. This is a locking test, not committed two-buyer order UAT.",
    );
  } finally {
    await second.query("ROLLBACK");
    await first.query("ROLLBACK");
    second.release();
    first.release();
    await pool.end();
  }
}
main().catch((e: unknown) => {
  console.error("Stock lock test failed", {
    code: (e as { code?: string }).code,
  });
  process.exitCode = 1;
});
