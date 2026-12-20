import assert from "node:assert/strict";
import test from "node:test";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001",
  sku = "00000000-0000-4000-8000-000000000002",
  base = "https://enab.example.invalid";
test("shared routes require Bearer, reject cross-origin writes and never expose private shared subroutes", async () => {
  let calls = 0;
  const config = {
    upstream: "http://127.0.0.1:4000",
    deployed: false,
    oidc: async () => undefined,
    fetch: async () => {
      calls++;
      return Response.json({ ok: true });
    },
  };
  for (const [method, route] of [
    ["GET", "commerce/shared"],
    ["POST", "commerce/shared"],
    ["GET", "commerce/shared/" + id],
    ...[
      "notify",
      "accept",
      "handoff",
      "approve",
      "resume",
      "revoke",
      "items",
    ].map((a) => ["POST", `commerce/shared/${id}/${a}`]),
    ["PATCH", `commerce/shared/${id}/items/${sku}`],
    ["DELETE", `commerce/shared/${id}/items/${sku}`],
  ]) {
    const req = new Request(base + "/api/backend/" + route, {
      method,
      headers: {
        Authorization: "Bearer synthetic-only",
        Origin: base,
        "Content-Type": "application/json",
      },
      ...(method === "GET" ? {} : { body: "{}" }),
    });
    assert.equal(
      (await proxyBackend(req, route.split("/"), config)).status,
      200,
    );
  }
  const before = calls;
  for (const leaf of ["addresses", "payments", "orders", "checkout"]) {
    const route = `commerce/shared/${id}/${leaf}`,
      req = new Request(base + "/api/backend/" + route, {
        headers: { Authorization: "Bearer synthetic-only" },
      });
    assert.equal(
      (await proxyBackend(req, route.split("/"), config)).status,
      404,
    );
  }
  const route = "commerce/shared/" + id + "/approve";
  assert.equal(
    (
      await proxyBackend(
        new Request(base + "/api/backend/" + route, {
          method: "POST",
          headers: { Origin: base, "Content-Type": "application/json" },
          body: "{}",
        }),
        route.split("/"),
        config,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await proxyBackend(
        new Request(base + "/api/backend/" + route, {
          method: "POST",
          headers: {
            Origin: "https://outside.invalid",
            Authorization: "Bearer synthetic-only",
            "Content-Type": "application/json",
          },
          body: "{}",
        }),
        route.split("/"),
        config,
      )
    ).status,
    403,
  );
  assert.equal(calls, before);
});
