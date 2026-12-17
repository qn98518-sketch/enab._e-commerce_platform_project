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
