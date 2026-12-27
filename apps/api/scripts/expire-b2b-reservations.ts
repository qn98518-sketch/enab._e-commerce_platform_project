// Foreground operator job only. No scheduler or background service is installed.
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { B2BService } from "../src/b2b/service";
async function main() {
  if (!process.argv.includes("--run")) {
    console.log(
      "Dry run: no connection opened. After approval, use --run --once --actor=<authorized B2B operator UUID>; cancels at most 20 overdue unpaid orders and releases their holds.",
    );
    return;
  }
  const actor = process.argv.find((v) => v.startsWith("--actor="))?.slice(8);
  if (
    !actor ||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
      actor,
    )
  )
    throw Error("An approved operator UUID is required.");
  if (!process.argv.includes("--once"))
    throw Error(
      "Explicit --once is required; install a scheduler separately after approval.",
    );
  const pool = createPool();
  try {
    console.log(
      JSON.stringify(
        await new B2BService(new WorkspaceContext(pool)).expire(actor),
      ),
    );
  } finally {
    await pool.end();
  }
}
main().catch(() => {
  console.error("B2B expiry job failed; inspect sanitized application status.");
  process.exitCode = 1;
});
