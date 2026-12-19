import assert from "node:assert/strict";
import { test } from "node:test";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001";
const paths: [[string, string], ...[string, string][]] = [
  ["GET", "commerce/cart"],
  ["POST", "commerce/cart/items"],
  ["POST", "commerce/cart/price"],
  ["PATCH", `commerce/cart/items/${id}`],
  ["DELETE", `commerce/cart/items/${id}`],
  ["POST", "commerce/quotes"],
  ["POST", "commerce/checkouts"],
  ["GET", `commerce/checkouts/${id}`],
  ["GET", "commerce/orders"],
  ["POST", `commerce/orders/${id}/cancel`],
];
test("all commerce routes reject guests before contacting the private upstream", async () => {
  for (const [method, path] of paths) {
    let called = false;
    const r = await proxyBackend(
      new Request("https://web.example.invalid/api/backend/" + path, {
        method,
      }),
      path.split("/"),
      {
        upstream: "https://api.example.invalid",
        deployed: true,
        oidc: async () => {
          called = true;
          return undefined;
        },
      },
    );
    assert.equal(r.status, 401, method + " " + path);
    assert.equal(called, false);
    assert.equal(r.headers.get("cache-control"), "no-store");
  }
});
test("same-origin authenticated checkout preserves a structured 409 quote without forwarding cookies", async () => {
  const data = {
    status: "changed",
    quote: { id },
    changes: ["Tồn đã thay đổi."],
  };
  const r = await proxyBackend(
    new Request("https://web.example.invalid/api/backend/commerce/checkouts", {
      method: "POST",
      headers: {
        Authorization: "Bearer synthetic",
        "Content-Type": "application/json",
        Origin: "https://web.example.invalid",
      },
      body: JSON.stringify({ quoteId: id, requestKey: id }),
    }),
    ["commerce", "checkouts"],
    {
      upstream: "https://api.example.invalid",
      deployed: false,
      oidc: async () => undefined,
      fetch: async () => Response.json(data, { status: 409 }),
    },
  );
  assert.equal(r.status, 409);
  assert.deepEqual(await r.json(), data);
});
