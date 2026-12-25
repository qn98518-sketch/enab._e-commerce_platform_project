import assert from "node:assert/strict";
import test from "node:test";
import { supabaseDatabaseOptions } from "../src/supabase-database";
import { localPool } from "../src/database/database";
import { phase1Pool } from "../src/database/phase1/connection";
const ref = "abcdefghijklmnopqrst";
const env = {
  SUPABASE_URL: `https://${ref}.supabase.co`,
  DATABASE_URL: `postgresql://enab_app.${ref}:fixture@aws-1-eu-north-1.pooler.supabase.com:5432/postgres`,
};
test("database always targets the Auth project with verified TLS", () => {
  const options = supabaseDatabaseOptions(env);
  assert.deepEqual(options.ssl, { rejectUnauthorized: true });
  assert.doesNotThrow(() =>
    supabaseDatabaseOptions({
      ...env,
      DATABASE_URL: `postgresql://enab_app:fixture@db.${ref}.supabase.co/postgres`,
    }),
  );
  const cleaned = supabaseDatabaseOptions({
    ...env,
    DATABASE_URL: env.DATABASE_URL + "?sslmode=disable",
  });
  assert.equal(
    new URL(String(cleaned.connectionString)).searchParams.has("sslmode"),
    false,
  );
});
test("all local/private/unrelated hosts are rejected before constructing a pool", () => {
  for (const host of [
    "localhost",
    "127.0.0.1",
    "[::1]",
    "10.0.0.1",
    "db.otherproject00000000.supabase.co",
    "aws-1-eu-north-1.pooler.supabase.com.attacker.test",
  ])
    assert.throws(() =>
      supabaseDatabaseOptions({
        ...env,
        DATABASE_URL: `postgresql://enab_app:fixture@${host}:5432/postgres`,
      }),
    );
  assert.throws(() =>
    supabaseDatabaseOptions({ ...env, DATABASE_TLS: "false" }),
  );
  assert.throws(() =>
    supabaseDatabaseOptions({
      ...env,
      DATABASE_URL: env.DATABASE_URL.replace(ref, "otherproject00000000"),
    }),
  );
  assert.throws(() =>
    supabaseDatabaseOptions({
      ...env,
      DATABASE_URL: env.DATABASE_URL.replace("enab_app.", "postgres."),
    }),
  );
  assert.throws(() => supabaseDatabaseOptions({ ...env, SUPABASE_URL: "" }));
  for (const query of [
    "host=127.0.0.1",
    "port=55432",
    "user=postgres",
    "database=enab_local",
    "ssl=false",
    "options=unsafe",
  ])
    assert.throws(() =>
      supabaseDatabaseOptions({
        ...env,
        DATABASE_URL: env.DATABASE_URL + "?" + query,
      }),
    );
  assert.throws(() => localPool(), /retired/);
  assert.throws(() => phase1Pool(), /retired/);
});

test("Vercel uses transaction pooling with a bounded per-instance pool while admin/session clients stay unchanged", () => {
  const options = supabaseDatabaseOptions({ ...env, VERCEL: "1" });
  const before = new URL(env.DATABASE_URL);
  const after = new URL(String(options.connectionString));
  assert.equal(after.port, "6543");
  assert.equal(after.hostname, before.hostname);
  assert.equal(after.username, before.username);
  assert.equal(after.password, before.password);
  assert.deepEqual(options.ssl, { rejectUnauthorized: true });
  assert.equal(options.max, 2);
  assert.equal(options.min, 0);
  assert.equal(options.idleTimeoutMillis, 10000);
  const admin = supabaseDatabaseOptions(
    { ...env, VERCEL: "1", DATABASE_ADMIN_URL: env.DATABASE_URL },
    true,
  );
  assert.equal(new URL(String(admin.connectionString)).port, "5432");
  assert.equal(
    new URL(String(supabaseDatabaseOptions(env).connectionString)).port,
    "5432",
  );
});
