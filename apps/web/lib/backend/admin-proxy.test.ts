import assert from "node:assert/strict";
import test from "node:test";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001";
const config = {
  upstream: "https://api.example.test",
  deployed: false,
  oidc: async () => undefined,
  fetch: async () => Response.json({ ok: true }),
};
const get = [
  "academy/mine",
  "academy/schedule",
  "academy/support",
  "academy/learn/" + id,
  "admin/access",
  "admin/summary",
  "admin/people",
  "admin/requests",
  "admin/practice",
  "admin/options/physical",
  "admin/options/b2b-invitations",
  "admin/options/ai-photo",
  "admin/tables/buyers",
  "academy/catalog",
  "academy/manage/courses",
  "academy/courses/" + id,
  "b2b/mine",
  "community/feed",
  "cms/entries",
  "cms/entries/" + id,
  "cms/consents",
];
const post = [
  "academy/support",
  "academy/registrations/" + id + "/cancel",
  "academy/enrollments/" + id + "/units/" + id + "/quiz",
  "admin/accounts/" + id + "/status",
  "admin/role-grants",
  "admin/workflows",
  "admin/practice",
  "admin/role-grants/" + id + "/revoke",
  "academy/manage/courses",
  "academy/resources/" + id + "/transition",
  "academy/enrollments/" + id + "/units/" + id + "/complete",
  "b2b/policies",
  "b2b/quotes/" + id + "/respond",
  "community/tags",
  "cms/entries",
  "cms/entries/" + id + "/consents",
  "cms/consents/" + id + "/withdraw",
  "admin/catalog/skus/" + id + "/stock",
  "community/records/" + id + "/moderate",
];
test("Every new Admin/domain read route requires an enab bearer", async () => {
  for (const path of get) {
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + path),
      path.split("/"),
      config,
    );
    assert.equal(r.status, 401, path);
  }
});
test("Every new write rejects cross-site origins before upstream", async () => {
  let calls = 0;
  for (const path of post) {
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + path, {
        method: "POST",
        headers: {
          Authorization: "Bearer fixture",
          Origin: "https://evil.test",
          "Content-Type": "application/json",
        },
        body: "{}",
      }),
      path.split("/"),
      {
        ...config,
        fetch: async () => {
          calls++;
          return Response.json({});
        },
      },
    );
    assert.equal(r.status, 403, path);
  }
  assert.equal(calls, 0);
});
test("Admin proxy does not expose arbitrary tables, auth identities or arbitrary actions", async () => {
  for (const path of [
    "admin/tables/auth.users",
    "admin/sql",
    "admin/options/sessions",
    "admin/accounts/" + id + "/delete",
    "academy/manage/secret",
    "b2b/quotes/" + id + "/force-pay",
    "community/raw",
  ]) {
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + path, {
        headers: { Authorization: "Bearer fixture" },
      }),
      path.split("/"),
      config,
    );
    assert.equal(r.status, 404, path);
  }
});
test("Allowlisted Admin read forwards bearer but strips browser cookies", async () => {
  let forwarded: Headers | undefined;
  const r = await proxyBackend(
    new Request("https://shop.test/api/backend/admin/access", {
      headers: {
        Authorization: "Bearer fixture",
        Cookie: "private_browser_session=example",
      },
    }),
    ["admin", "access"],
    {
      ...config,
      fetch: async (_url, init) => {
        forwarded = new Headers(init?.headers);
        return Response.json({ screens: [] });
      },
    },
  );
  assert.equal(r.status, 200);
  assert.equal(forwarded?.get("authorization"), "Bearer fixture");
  assert.equal(forwarded?.get("cookie"), null);
});

test("CMS public feed alone is readable without an enab bearer", async () => {
  let calls = 0;
  const r = await proxyBackend(
    new Request("https://shop.test/api/backend/cms/public?channel=marketplace"),
    ["cms", "public"],
    {
      ...config,
      fetch: async () => {
        calls++;
        return Response.json({ items: [], managedKinds: [] });
      },
    },
  );
  assert.equal(r.status, 200);
  assert.equal(calls, 1);
});

test("Only published Academy catalog, outline and workshops are public", async () => {
  for (const path of [
    "academy/public/catalog",
    "academy/public/courses/" + id,
    "academy/public/workshops",
  ]) {
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + path),
      path.split("/"),
      config,
    );
    assert.equal(r.status, 200, path);
  }
  for (const path of [
    "academy/public/manage/courses",
    "academy/public/mine",
    "academy/public/enrollments/" + id,
  ]) {
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + path),
      path.split("/"),
      config,
    );
    assert.equal(r.status, 404, path);
  }
  const path = "academy/enrollments/" + id + "/units/" + id + "/state";
  assert.equal(
    (
      await proxyBackend(
        new Request("https://shop.test/api/backend/" + path, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: "{}",
        }),
        path.split("/"),
        config,
      )
    ).status,
    401,
  );
});
