import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import { requireAuthDatabase } from "../src/runtime-readiness";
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
