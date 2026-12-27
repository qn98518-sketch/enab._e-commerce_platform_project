// Produces reviewable SQL files only. Never opens a database connection.
import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
const files = [
  "20261224170000_admin_portal_core.sql",
  "20261224171000_academy.sql",
  "20261224172000_b2b_workflows.sql",
  "20261224173000_community.sql",
  "20261224174000_admin_catalog.sql",
  "20261224175000_managed_content.sql",
];
const strip = (s) => s.replace(/^BEGIN;\s*$/m, "").replace(/^COMMIT;\s*$/m, "");
const guard = `DO $precheck$ BEGIN IF EXISTS(SELECT FROM supabase_migrations.schema_migrations WHERE version=ANY(ARRAY['20261224170000','20261224171000','20261224172000','20261224173000','20261224174000','20261224175000'])) THEN RAISE EXCEPTION 'An Admin migration version is already registered; inspect instead of replaying';END IF;END $precheck$;`;
const manifest = [];
const body = files
  .map((name) => {
    const source = readFileSync(
        new URL("../supabase/migrations/" + name, import.meta.url),
        "utf8",
      ),
      hash = createHash("sha256").update(source).digest("hex"),
      version = name.slice(0, 14),
      label = name.slice(15, -4);
    if (source.includes("$enab_source$"))
      throw Error("Unexpected source delimiter");
    manifest.push({ name, sha256: hash });
    return (
      "-- " +
      name +
      " sha256:" +
      hash +
      "\n" +
      strip(source) +
      "\nINSERT INTO supabase_migrations.schema_migrations(version,name,statements,created_by) VALUES('" +
      version +
      "','" +
      label +
      "',ARRAY[$enab_source$" +
      source +
      "$enab_source$],current_user);\n"
    );
  })
  .join("\n");
const start =
  "-- PROPOSED: qkafgpdhtqqwduoyojcx only. Review/approve before running.\nBEGIN;\nSET LOCAL lock_timeout='3s';\nSET LOCAL statement_timeout='60s';\n" +
  guard +
  "\n";
writeFileSync(
  new URL("../../tools/admin-portal/apply-admin-core.sql", import.meta.url),
  start + body + "\nCOMMIT;\nSELECT 'ADMIN_SCHEMA_APPLIED' AS result;\n",
);
const roles = strip(
  readFileSync(
    new URL("../scripts/provision-admin-uat.sql", import.meta.url),
    "utf8",
  ),
);
const roleCheck = `
DO $verify$ DECLARE actor uuid;domain text;BEGIN
 FOR actor IN SELECT id FROM enab.account WHERE lower(email) IN('qn98518@gmail.com','quannmth03121@fpt.edu.vn') AND status='active' LOOP
  FOREACH domain IN ARRAY ARRAY['catalog','cms','academy','community','b2b'] LOOP
   IF NOT enab.has_permission(actor,'admin.'||domain||'.read') OR NOT enab.has_permission(actor,'admin.'||domain||'.manage') THEN RAISE EXCEPTION 'Expected domain permission missing';END IF;
  END LOOP;
 END LOOP;
END $verify$;
ROLLBACK;
SELECT 'ADMIN_UAT_ROLE_ROLLBACK_OK' AS result,to_regclass('enab.admin_command') IS NULL AS schema_rolled_back,(SELECT count(*)::integer FROM enab.account_roles WHERE role_code=ANY(ARRAY['admin_catalog_operator','admin_cms_operator','admin_academy_operator','admin_community_operator','admin_b2b_operator']) AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())) AS active_domain_grants_remaining,(SELECT count(*)::integer FROM supabase_migrations.schema_migrations WHERE version=ANY(ARRAY['20261224170000','20261224171000','20261224172000','20261224173000','20261224174000','20261224175000'])) AS migration_records_remaining;
`;
writeFileSync(
  new URL("../../tools/admin-portal/uat-role-rollback.sql", import.meta.url),
  start + body + roles + roleCheck,
);
writeFileSync(
  new URL("../../tools/admin-portal/uat-role-rollback.txt", import.meta.url),
  start + body + roles + roleCheck,
);
writeFileSync(
  new URL("../../tools/admin-portal/migration-plan.json", import.meta.url),
  JSON.stringify(
    {
      project: "qkafgpdhtqqwduoyojcx",
      migrations: manifest,
      applied: false,
      accountGrants: 10,
      grantDays: 7,
    },
    null,
    2,
  ),
);
console.log(
  JSON.stringify({
    migrations: files.length,
    applyFile: "tools/admin-portal/apply-admin-core.sql",
    rollbackFile: "tools/admin-portal/uat-role-rollback.sql",
    connected: false,
  }),
);
