// Optional foreground worker; never install/start automatically. In-app only.
import { createPool } from "../src/database";
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      "Dry run only: use --run --actor=<approved business-account UUID> --once to dispatch up to20 NEW tagged in-app events. No connection opened.",
    );
    return;
  }
  const actor = process.argv.find((v) => v.startsWith("--actor="))?.slice(8);
  if (!actor || !/^[0-9a-f-]{36}$/i.test(actor))
    throw Error("An explicitly approved business-account UUID is required.");
  const pool = createPool();
  try {
    do {
      const c = await pool.connect();
      try {
        await c.query("BEGIN");
        await c.query("SET LOCAL statement_timeout='10s'");
        await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
        const r = await c.query<{ n: number }>(
          "SELECT enab.dispatch_order_notifications(20) AS n",
        );
        await c.query("COMMIT");
        console.log(JSON.stringify({ dispatched: r.rows[0].n }));
      } catch (e) {
        await c.query("ROLLBACK");
        throw e;
      } finally {
        c.release();
      }
      if (process.argv.includes("--once")) break;
      await new Promise((r) => setTimeout(r, 30000));
    } while (true);
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error(
    "Order notification worker failed; inspect sanitized runtime/DB status.",
  );
  process.exitCode = 1;
});
