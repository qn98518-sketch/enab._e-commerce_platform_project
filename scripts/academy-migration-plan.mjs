// Generate reviewable Academy SQL only. Never connects to a database.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const source = readFileSync(
  new URL(
    "../supabase/migrations/20261225110000_academy_learning.sql",
    import.meta.url,
  ),
  "utf8",
);
const body = source.replace(/^BEGIN;\s*$/m, "").replace(/^COMMIT;\s*$/m, "");
const folder = new URL("../../tools/academy/", import.meta.url);
const start =
  "BEGIN;\nSET LOCAL lock_timeout='3s';\nSET LOCAL statement_timeout='45s';\n";
const verify = `DO $verify$ DECLARE t text;BEGIN
 FOREACH t IN ARRAY ARRAY['academy_learning_state','academy_quiz_key'] LOOP
  IF NOT EXISTS(SELECT FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='enab' AND c.relname=t AND c.relrowsecurity) THEN RAISE EXCEPTION 'Expected RLS missing';END IF;
  IF has_table_privilege('anon','enab.'||t,'SELECT') OR has_table_privilege('authenticated','enab.'||t,'SELECT') THEN RAISE EXCEPTION 'Unexpected browser grant';END IF;
 END LOOP;
 IF has_function_privilege('anon','enab.academy_grade_quiz(uuid,uuid,integer,jsonb)','EXECUTE') OR has_function_privilege('authenticated','enab.academy_grade_quiz(uuid,uuid,integer,jsonb)','EXECUTE') OR NOT has_function_privilege('enab_app','enab.academy_grade_quiz(uuid,uuid,integer,jsonb)','EXECUTE') THEN RAISE EXCEPTION 'Unexpected function privilege';END IF;
END $verify$;`;
const preflight =
  start +
  body +
  verify +
  "\nROLLBACK;\nSELECT 'ACADEMY_LEARNING_SCHEMA_ROLLBACK_OK' AS result,to_regclass('enab.academy_learning_state') IS NULL AS state_rolled_back,to_regclass('enab.academy_quiz_key') IS NULL AS keys_rolled_back;\n";
const apply =
  start +
  "DO $guard$ BEGIN IF EXISTS(SELECT FROM supabase_migrations.schema_migrations WHERE version='20261225110000') THEN RAISE EXCEPTION 'Migration already registered; do not replay';END IF;END $guard$;\n" +
  body +
  verify +
  "\nINSERT INTO supabase_migrations.schema_migrations(version,name,statements,created_by) VALUES('20261225110000','academy_learning',ARRAY[$academy_source$" +
  source +
  "$academy_source$],current_user);\nCOMMIT;\nSELECT 'ACADEMY_LEARNING_APPLIED' AS result;\n";
for (const ext of ["sql", "txt"]) {
  writeFileSync(new URL("schema-rollback." + ext, folder), preflight);
  writeFileSync(new URL("apply-learning." + ext, folder), apply);
}
console.log(
  JSON.stringify({
    prepared: true,
    connectionOpened: false,
    migration: "20261225110000",
    sha256: createHash("sha256").update(source).digest("hex"),
  }),
);
