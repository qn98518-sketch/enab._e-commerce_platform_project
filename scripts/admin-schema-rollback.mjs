// Generates a reviewable DDL/privilege preflight. Does not connect to any database.
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { adminTables } = require("../apps/api/dist/src/admin/tables.js");
const { sourceTables } = require("../apps/api/dist/src/admin/source-tables.js");
const migrations = [
  "20261224170000_admin_portal_core.sql",
  "20261224171000_academy.sql",
  "20261224172000_b2b_workflows.sql",
  "20261224173000_community.sql",
  "20261224174000_admin_catalog.sql",
  "20261224175000_managed_content.sql",
];
const header =
  "-- REVIEW BEFORE RUNNING: Supabase qkafgpdhtqqwduoyojcx, owner connection only.\n-- Schema/projection/privilege preflight, not business or concurrency UAT.\n-- No account grants, data fixtures, order changes, or persistent DDL.\nBEGIN;\nSET LOCAL statement_timeout='60s';\nSET LOCAL lock_timeout='3s';\n";
const ddl = migrations
  .map(
    (name) =>
      "\n-- SOURCE " +
      name +
      "\n" +
      readFileSync(
        new URL("../supabase/migrations/" + name, import.meta.url),
        "utf8",
      )
        .replace(/^BEGIN;\s*$/m, "")
        .replace(/^COMMIT;\s*$/m, ""),
  )
  .join("\n");
const checks = `
DO $preflight$ DECLARE t text; BEGIN
 FOREACH t IN ARRAY ARRAY['admin_command','academy_resource','academy_resource_version','academy_enrollment','academy_learning_event','academy_submission','academy_registration','academy_certificate','academy_feedback','academy_command','b2b_policy','b2b_assessment','b2b_grant','b2b_offer','b2b_rfq','b2b_quote','b2b_order','b2b_reservation','b2b_command','community_record','community_membership','community_tag','community_sanction','community_live','community_command','publication_consent','cms_revision_snapshot','cms_command'] LOOP
   IF NOT has_table_privilege('enab_app','enab.'||t,'SELECT') THEN RAISE EXCEPTION 'Missing runtime SELECT for %',t;END IF;
   IF NOT (SELECT relrowsecurity FROM pg_class WHERE oid=('enab.'||t)::regclass) THEN RAISE EXCEPTION 'RLS missing for %',t;END IF;
   IF has_table_privilege('anon','enab.'||t,'SELECT') OR has_table_privilege('authenticated','enab.'||t,'SELECT') THEN RAISE EXCEPTION 'Unexpected browser table privilege for %',t;END IF;
 END LOOP;
 IF has_table_privilege('enab_app','enab.academy_enrollment','UPDATE') THEN RAISE EXCEPTION 'Unexpected enrollment UPDATE privilege';END IF;
 IF EXISTS(SELECT FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname='enab' AND p.proname IN('academy_confirmed_seats','b2b_open_order_count','cms_consent_active') AND (has_function_privilege('anon',p.oid,'EXECUTE') OR has_function_privilege('authenticated',p.oid,'EXECUTE') OR NOT has_function_privilege('enab_app',p.oid,'EXECUTE'))) THEN RAISE EXCEPTION 'Unexpected aggregate helper privileges';END IF;
END $preflight$;
-- Run projections as the Dashboard owner. Runtime grants are asserted separately; no role membership is changed.
`;
const projections = Object.entries({ ...adminTables, ...sourceTables })
  .map(
    ([screen, t]) =>
      "-- projection: " +
      screen +
      "\nSELECT * FROM (" +
      t.select +
      ") checked_projection LIMIT 0;",
  )
  .join("\n");
const out = new URL(
  "../../tools/admin-portal/schema-rollback.sql",
  import.meta.url,
);
writeFileSync(
  out,
  header +
    ddl +
    checks +
    projections +
    "\nROLLBACK;\nSELECT 'ADMIN_SCHEMA_ROLLBACK_OK' AS result, 71 AS projections_checked, to_regclass('enab.admin_command') IS NULL AS admin_rolled_back, to_regclass('enab.academy_resource') IS NULL AS academy_rolled_back, to_regclass('enab.b2b_order') IS NULL AS b2b_rolled_back, to_regclass('enab.community_record') IS NULL AS community_rolled_back, to_regclass('enab.publication_consent') IS NULL AS cms_rolled_back;\n-- Entire transaction was rolled back; owner/schema checks do not substitute for runtime RLS tests.\n",
);
console.log(
  JSON.stringify({
    migrations: migrations.length,
    projections: Object.keys({ ...adminTables, ...sourceTables }).length,
    output: "tools/admin-portal/schema-rollback.sql",
    connected: false,
  }),
);
