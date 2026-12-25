// Read-only verification of the exact approved Drive content; no DDL or seed writes.
import { writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { createPool } from "../src/database";
async function main() {
  const pool = createPool(),
    c = await pool.connect();
  try {
    await c.query("BEGIN READ ONLY");
    await c.query("SET LOCAL statement_timeout='15s'");
    const actor = (
      await c.query(
        "SELECT id FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active' AND closed_at IS NULL",
      )
    ).rows[0]?.id;
    if (!actor) throw Error("Publisher unavailable");
    await c.query("SELECT set_config('enab.actor_id',$1,true)", [actor]);
    const result = (
      await c.query(
        `SELECT count(*)::int AS resources,
   count(*) FILTER(WHERE kind='instructors')::int AS instructors,
   count(*) FILTER(WHERE kind='courses')::int AS courses,
   count(*) FILTER(WHERE data->>'kind'='chapter')::int AS chapters,
   count(*) FILTER(WHERE data->>'kind'='lesson')::int AS lessons,
   count(*) FILTER(WHERE status='draft')::int AS drafts,
   count(*) FILTER(WHERE status='published')::int AS published,
   count(*) FILTER(WHERE data->>'kind'='lesson' AND data->>'sourceUrl' LIKE 'https://drive.google.com/file/d/%' AND data->>'resourceUrl' IS NULL)::int AS prepared_source_lessons,
   count(*) FILTER(WHERE data->>'kind'='lesson' AND status='published' AND data->>'resourceUrl'=data->>'sourceUrl' AND data->>'transcriptPending'='true' AND data->>'transcript'='')::int AS opened_pending_video_lessons,
   count(DISTINCT data->>'sourceRef')::int AS distinct_sources
   FROM enab.academy_resource WHERE starts_with(data->>'sourceRef',$1)`,
        ["drive:122Zl0MpJjM7XAbJ2MfGRuU_aXkxROp2o:"],
      )
    ).rows[0];
    await c.query("ROLLBACK");
    const report = { at: new Date().toISOString(), readOnly: true, ...result };
    writeFileSync(
      resolve(
        __dirname,
        "../../../../tools/academy/" +
          (result.published === 44
            ? "publish-verification.json"
            : "import-verification.json"),
      ),
      JSON.stringify(report, null, 2),
    );
    console.log(JSON.stringify(report));
  } finally {
    await c.query("ROLLBACK").catch(() => {});
    c.release();
    await pool.end();
  }
}
main().catch(() => {
  console.error("Read-only Academy import verification failed");
  process.exitCode = 1;
});
