import assert from "node:assert/strict";
import test from "node:test";
import type { Pool } from "pg";
import {
  requireAuthDatabase,
  requireRuntimeDatabase,
} from "../src/runtime-readiness";
test("startup fails closed when Auth database functions are missing or inaccessible", async () => {
  const fake = (rows: unknown[]) =>
    ({ query: async (sql: string) => ({ rows }) }) as unknown as Pick<
      Pool,
      "query"
    >;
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
  const pool = {
    query: async (sql: string) => ({
      rows: sql.includes("information_schema.columns")
        ? [{ table_name: "claim", column_name: "assigned_to" }]
        : [],
    }),
  } as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () => requireRuntimeDatabase(pool),
    /Business database is not ready/,
  );
});

test("commerce readiness rejects missing private runtime dependencies", async () => {
  const queries: string[] = [];
  const pool = {
    query: async (sql: string) => {
      queries.push(sql);
      return {
        rows: sql.includes("commerce dependencies")
          ? [{ missing: "commerce dependencies" }]
          : [],
      };
    },
  } as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () => requireRuntimeDatabase(pool),
    /checkout runtime grants/,
  );
  const preflight = queries.at(-1) ?? "";
  assert.ok(preflight.includes("enab.can_assist_cart(uuid,uuid)"));
  assert.ok(preflight.includes("enab.cart_invite"));
  assert.ok(preflight.includes("enab.payment"));
});

test("manual fulfilment readiness fails closed when command/review/dispatcher functions are missing", async () => {
  const pool = {
    query: async (sql: string) => ({
      rows: sql.includes("command_seller_order")
        ? [{ signature: "enab.command_seller_order" }]
        : [],
    }),
  } as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () => requireRuntimeDatabase(pool),
    /Manual fulfilment database/,
  );
});

test("buyer readiness fails closed until after-sales migration is present", async () => {
  const pool = {
    query: async (sql: string) => ({
      rows: sql.includes("buyer_case_command")
        ? [{ signature: "enab.buyer_case_command" }]
        : [],
    }),
  } as unknown as Pick<Pool, "query">;
  await assert.rejects(
    () => requireRuntimeDatabase(pool),
    /Buyer after-sales migration/,
  );
});
