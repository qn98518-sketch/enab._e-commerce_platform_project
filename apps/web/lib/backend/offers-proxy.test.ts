import assert from "node:assert/strict";
import { test } from "node:test";
import { proxyBackend } from "./proxy";
const empty = {
  serverNow: "2026-12-20T00:00:00.000Z",
  vouchers: [],
  products: [],
};

test("offers GET is public, no-store, and writes or nested paths are not exposed", async () => {
  for (const [method, path, expected] of [
    ["GET", "offers", 200],
    ["POST", "offers", 404],
    ["GET", "offers/private", 404],
  ] as const) {
    let upstream = 0;
    const response = await proxyBackend(
      new Request("https://web.example.invalid/api/backend/" + path, {
        method,
      }),
      path.split("/"),
      {
        upstream: "https://api.example.invalid",
        deployed: true,
        oidc: async () => "synthetic",
        fetch: async () => {
          upstream++;
          return Response.json(empty);
        },
      },
    );
    assert.equal(response.status, expected);
    assert.equal(upstream, expected === 200 ? 1 : 0);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
