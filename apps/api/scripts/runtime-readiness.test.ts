import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import {
  requireAuthDatabase,
  requireRuntimeDatabase,
} from "../src/runtime-readiness";
test("startup fails closed when Auth database functions are missing or inaccessible", async () => {
  const fake = (rows: unknown[]) =>
    ({ query: async () => ({ rows }) }) as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () =>
      requireAuthDatabase(
        fake([{ signature: "enab.auth_session_deadline(uuid,uuid)" }]),
      ),
    /Auth database is not ready/,
  );
  await assert.doesNotReject(() => requireAuthDatabase(fake([])));
});
test("business readiness rejects missing account/verification extensions after Auth is ready", async () => {
  let calls = 0;
  const pool = {
    query: async () => ({
      rows:
        ++calls === 2
          ? [{ table_name: "claim", column_name: "assigned_to" }]
          : [],
    }),
  } as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () => requireRuntimeDatabase(pool),
    /Business database is not ready/,
  );
});
