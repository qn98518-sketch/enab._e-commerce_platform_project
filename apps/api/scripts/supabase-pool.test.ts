import assert from "node:assert/strict";
import test from "node:test";
import { Pool, type PoolClient } from "pg";
import { SupabasePool } from "../src/supabase-pool";
const env = {
  SUPABASE_URL: "https://abcdefghijklmnopqrst.supabase.co",
  DATABASE_URL:
    "postgresql://enab_app.abcdefghijklmnopqrst:fixture@aws-0-eu-north-1.pooler.supabase.com:5432/postgres",
};
test("promise and callback acquisition retry a temporary DNS failure before any SQL executes", async (t) => {
  let calls = 0;
  const client = { release: () => {} } as PoolClient;
  t.mock.method(Pool.prototype, "connect", async () => {
    if (++calls % 2)
      throw Object.assign(new Error("DNS unavailable"), { code: "EAI_AGAIN" });
    return client;
  });
  const pool = new SupabasePool(env);
  try {
    assert.equal(await pool.connect(), client);
    await new Promise<void>((resolve, reject) =>
      pool.connect((error, connected, release) => {
        if (error) return reject(error);
        assert.equal(connected, client);
        assert.equal(release, client.release);
        resolve();
      }),
    );
    assert.equal(calls, 4);
  } finally {
    await pool.end();
  }
});
test("connection retry is bounded and never retries authentication/certificate failures", async (t) => {
  let code = "EAI_AGAIN",
    calls = 0;
  t.mock.method(Pool.prototype, "connect", async () => {
    calls++;
    throw Object.assign(new Error("Connection rejected"), { code });
  });
  const pool = new SupabasePool(env);
  try {
    await assert.rejects(() => pool.connect());
    assert.equal(calls, 2);
    for (const next of ["28P01", "SELF_SIGNED_CERT_IN_CHAIN"]) {
      code = next;
      calls = 0;
      await assert.rejects(() => pool.connect());
      assert.equal(calls, 1);
    }
  } finally {
    await pool.end();
  }
});
