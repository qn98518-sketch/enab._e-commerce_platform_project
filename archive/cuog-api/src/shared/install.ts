import { readFileSync } from "node:fs";
import { PoolClient } from "pg";
import { strict as assert } from "node:assert";
function script(file: string): string {
  const raw = readFileSync("shared/sql/" + file + ".sql", "utf8").trim();
  if (!file.startsWith("enab_GD1_")) return raw;
  // Retain the supplied SQL byte-for-byte on disk. One outer transaction owns the install.
  assert.match(raw, /^BEGIN;\s*$/m);
  assert.match(raw, /COMMIT;$/);
  return raw.replace(/^BEGIN;\s*$/m, "").replace(/COMMIT;$/, "");
}
export async function shape(c: PoolClient): Promise<string[]> {
  const result =
    await c.query(`select t.table_name||'.'||c.column_name||':'||c.udt_name||':'||c.is_nullable as signature
 from information_schema.tables t join information_schema.columns c using(table_schema,table_name)
 where t.table_schema='enab' and t.table_type='BASE TABLE' order by 1`);
  return result.rows.map((r) => r.signature);
}
export async function check(c: PoolClient, columns = 538): Promise<void> {
  const [counts] = (
    await c.query(`select count(*) filter(where table_type='BASE TABLE') tables,
 count(*) filter(where table_type='VIEW') views,(select count(*) from enab.roles) roles,
 (select count(*) from enab.permissions) permissions from information_schema.tables where table_schema='enab'`)
  ).rows;
  assert.deepEqual(counts, {
    tables: "58",
    views: "3",
    roles: "11",
    permissions: columns === 538 ? "24" : "22",
  });
  assert.equal((await shape(c)).length, columns);
}
export async function baseline(c: PoolClient, legacy = false): Promise<void> {
  if (legacy) {
    await c.query(script("enab_GD1_PostgreSQL"));
    await c.query(
      "insert into enab.voucher(code,percent_off,max_discount,starts_at,ends_at) values('LEGACY',10,30000,now(),now()+interval '1 day')",
    );
    await c.query(script("enab_GD1_upgrade_v1_to_v2"));
  } else await c.query(script("enab_GD1_PostgreSQL_v2"));
  await check(c, 534);
}
export async function patch(c: PoolClient): Promise<void> {
  for (const name of [
    "01_integrity",
    "02_checkout",
    "03_lifecycle",
    "04_runtime",
    "05_assistance",
  ])
    await c.query(script(name));
  await check(c);
}
export async function install(
  c: PoolClient,
  verifyOnly = false,
): Promise<void> {
  await c.query("begin");
  try {
    await c.query(
      "select pg_advisory_xact_lock(hashtext('cuog-schema-install'))",
    );
    const exists = (await c.query("select to_regnamespace('enab') as schema"))
      .rows[0].schema;
    if (verifyOnly) {
      if (exists)
        throw Error("Verification requires a disposable empty enab namespace");
      await c.query("savepoint fresh");
      await baseline(c);
      await patch(c);
      const expected = await shape(c);
      await c.query("rollback to fresh");
      await baseline(c, true);
      await patch(c);
      assert.deepEqual(await shape(c), expected);
      assert.equal(
        (
          await c.query(
            "select title from enab.voucher where code='LEGACY' and enabled",
          )
        ).rows[0]?.title,
        "LEGACY",
      );
      await c.query("rollback");
      return;
    }
    if (!exists) {
      await baseline(c);
      await patch(c);
    } else {
      const versions = (
        await c.query(
          "select version from enab.schema_version order by version",
        )
      ).rows.map((r) => r.version);
      if (versions.length === 1 && versions[0] === "2.0") {
        await check(c, 534);
        await patch(c);
      } else {
        assert.deepEqual(
          versions,
          versions.length === 2
            ? ["2.0", "2.1-cuog.1"]
            : ["2.0", "2.1-cuog.1", "2.1-cuog.2"],
          "Refusing to overwrite an unknown database version",
        );
        await check(c);
        if (versions.length === 2) await c.query(script("05_assistance"));
      }
    }
    await c.query("select id from cuog.assistance_slot limit 0");
    await c.query("select id from cuog.assistance_request limit 0");
    await c.query("commit");
  } catch (error) {
    await c.query("rollback");
    throw error;
  }
}
