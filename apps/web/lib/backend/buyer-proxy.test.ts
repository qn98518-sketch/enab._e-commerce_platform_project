import assert from "node:assert/strict";
import { test } from "node:test";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001";
const routes: [string, string][] = [
  ["GET", "orders"],
  ["GET", "orders/" + id],
  ["GET", "cases"],
  ["GET", "cases/" + id],
  ["POST", "cases"],
  ["POST", "cases/" + id + "/action"],
  ["GET", "reviews"],
  ["POST", "reviews/" + id],
  ["GET", "manage"],
  ["POST", "manage/" + id],
  ["GET", "evidence/" + id],
];
test("every buyer, seller-case and evidence endpoint rejects a guest before upstream", async () => {
  for (const [method, p] of routes) {
    let called = false;
    const path = "commerce/buyer/" + p,
      r = await proxyBackend(
        new Request("https://app.invalid/api/backend/" + path, { method }),
        path.split("/"),
        {
          upstream: "https://api.invalid",
          deployed: true,
          oidc: async () => {
            called = true;
            return "qa";
          },
          fetch: async () => {
            called = true;
            return Response.json({});
          },
        },
      );
    assert.equal(r.status, 401, method + " " + p);
    assert.equal(called, false);
  }
});
test("private evidence is passed only with a safe attachment MIME, no browser cookies forwarded", async () => {
  for (const mime of ["image/webp", "text/html"]) {
    const path = "commerce/buyer/evidence/" + id,
      r = await proxyBackend(
        new Request("https://app.invalid/api/backend/" + path, {
          headers: {
            Authorization: "Bearer fixture",
            Cookie: "must-not-forward",
          },
        }),
        path.split("/"),
        {
          upstream: "https://api.invalid",
          deployed: false,
          oidc: async () => undefined,
          fetch: async (_url, init) => {
            assert.equal(new Headers(init?.headers).has("cookie"), false);
            return new Response("fixture", {
              headers: {
                "Content-Type": mime,
                "Content-Disposition": 'attachment; filename="evidence.webp"',
              },
            });
          },
        },
      );
    assert.equal(r.status, mime === "image/webp" ? 200 : 503);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
});
test("public reviews allow GET only and private queries do not become public", async () => {
  for (const [method, path, status] of [
    ["GET", "product-reviews", 200],
    ["POST", "product-reviews", 404],
    ["GET", "commerce/buyer/orders", 401],
  ] as const) {
    const r = await proxyBackend(
      new Request("https://app.invalid/api/backend/" + path, { method }),
      path.split("/"),
      {
        upstream: "https://api.invalid",
        deployed: false,
        oidc: async () => undefined,
        fetch: async () => Response.json([]),
      },
    );
    assert.equal(r.status, status);
  }
});
