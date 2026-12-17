import assert from "node:assert/strict";
import test, { after } from "node:test";
import type { ExecutionContext } from "@nestjs/common";
import type { Pool } from "pg";
import {
  createAuthGuard,
  providerClient,
  type AuthRequest,
} from "../src/auth-context";
const previousProviderUrl = process.env.SUPABASE_URL;
process.env.SUPABASE_URL = "https://abcdefghijklmnopqrst.supabase.co";
after(() => {
  if (previousProviderUrl === undefined) delete process.env.SUPABASE_URL;
  else process.env.SUPABASE_URL = previousProviderUrl;
});
const userId = "00000000-0000-4000-8000-000000000001",
  session = "00000000-0000-4000-8000-000000000002";
const token = (sub = userId) =>
  "header." +
  Buffer.from(JSON.stringify({ sub, session_id: session })).toString(
    "base64url",
  ) +
  ".signature";
function fixture(
  options: {
    noUser?: boolean;
    unverified?: boolean;
    missingSession?: boolean;
    sessionError?: boolean;
    locked?: boolean;
    providerError?: boolean;
    providerStatus?: number;
  } = {},
) {
  const request = {
    headers: { authorization: "Bearer " + token() },
    body: { accountId: "untrusted" },
  } as unknown as AuthRequest & { headers: { authorization: string } };
  const queries: string[] = [];
  const stats = { providerCalls: 0 };
  const pool = {
    query: async (sql: string) => {
      queries.push(sql);
      if (sql.includes("auth_session_deadline")) {
        if (options.sessionError) throw Error("Missing database function");
        return {
          rows: [
            {
              deadline: options.missingSession
                ? null
                : new Date(Date.now() + 86400000),
            },
          ],
        };
      }
      if (sql.includes("bind_auth_account"))
        return {
          rows: options.locked
            ? []
            : [
                {
                  id: "trusted-db-id",
                  email: "fixture@example.invalid",
                  display_name: "Fixture",
                },
              ],
        };
      return { rows: [{ preferences: {} }] };
    },
  } as unknown as Pool;
  const provider = (() => ({
    auth: {
      getUser: async () => {
        stats.providerCalls++;
        if (options.providerError) throw Error("Provider unavailable");
        return {
          data: {
            user: options.noUser
              ? null
              : {
                  id: userId,
                  email: "fixture@example.invalid",
                  email_confirmed_at: options.unverified
                    ? null
                    : new Date().toISOString(),
                  user_metadata: {},
                },
          },
          error:
            options.providerStatus === undefined
              ? null
              : { status: options.providerStatus },
        };
      },
    },
  })) as unknown as typeof providerClient;
  const guard = new (createAuthGuard(pool, provider))();
  const context = {
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { guard, context, request, queries, stats };
}
async function denied(options: Parameters<typeof fixture>[0], status: number) {
  const f = fixture(options);
  await assert.rejects(
    () => f.guard.canActivate(f.context),
    (e) =>
      !!e &&
      typeof e === "object" &&
      "getStatus" in e &&
      (e as { getStatus: () => number }).getStatus() === status,
  );
}
test("successful provider authentication must complete session check and business-account loading", async () => {
  const f = fixture();
  assert.equal(await f.guard.canActivate(f.context), true);
  assert.equal(f.request.auth.id, "trusted-db-id");
  assert.equal(f.queries.length, 3);
  assert.ok(Date.parse(f.request.auth.expiresAt) > Date.now());
});
test("unverified identity, expired/revoked session and locked account fail closed", async () => {
  await denied({ noUser: true }, 401);
  await denied({ unverified: true }, 401);
  await denied({ missingSession: true }, 401);
  await denied({ locked: true }, 403);
});
test("missing session SQL and provider outages return controlled 503", async () => {
  await denied({ sessionError: true }, 503);
  await denied({ providerError: true }, 503);
  for (const providerStatus of [0, 429, 500, 503])
    await denied({ providerStatus }, 503);
  await denied({ providerStatus: 401 }, 401);
});
test("JWT subject cannot be switched independently of the verified provider user", async () => {
  const f = fixture();
  f.request.headers.authorization =
    "Bearer " + token("00000000-0000-4000-8000-000000000099");
  await assert.rejects(() => f.guard.canActivate(f.context));
  assert.equal(f.queries.length, 0);
});
test("malformed and local tokens are rejected without contacting Supabase or the database", async () => {
  for (const token of [
    "a".repeat(64),
    "invalid.token.value",
    "a.b.c",
    "a".repeat(17000),
  ]) {
    const f = fixture();
    f.request.headers.authorization = "Bearer " + token;
    await assert.rejects(
      () => f.guard.canActivate(f.context),
      (e) => (e as { getStatus: () => number }).getStatus() === 401,
    );
    assert.equal(f.stats.providerCalls, 0);
    assert.equal(f.queries.length, 0);
  }
});
