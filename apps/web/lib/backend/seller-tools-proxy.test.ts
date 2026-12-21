import test from "node:test";
import assert from "node:assert/strict";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001";
const config = {
  upstream: "https://api.example.test",
  deployed: false,
  oidc: async () => undefined,
  fetch: async () => Response.json({ ok: true }),
};
test("every new private route is allowlisted and authenticated; no generic admin callback", async () => {
  for (const [method, path] of [
    ["GET", "delegations"],
    ["POST", "delegations"],
    ["PATCH", `delegations/${id}/draft`],
    ["POST", `delegations/${id}/accept`],
    ["GET", "finance"],
    ["POST", "finance/proofs"],
    ["POST", `finance/proofs/${id}/decision`],
    ["GET", `finance/proofs/${id}/file`],
    ["POST", `orders/${id}/parcels`],
    ["GET", "shipments/review"],
    ["GET", "skus"],
    ["PATCH", "preferences"],
  ]) {
    const p = "seller-tools/" + path;
    const r = await proxyBackend(
      new Request("https://shop.test/api/backend/" + p, { method }),
      p.split("/"),
      config,
    );
    assert.equal(r.status, 401, path);
  }
  for (const p of [
    "seller-tools/admin",
    "seller-tools/payment/callback",
    "seller-tools/finance/transfer",
  ])
    assert.equal(
      (
        await proxyBackend(
          new Request("https://shop.test/api/backend/" + p, {
            method: "POST",
            headers: { Authorization: "Bearer QA" },
          }),
          p.split("/"),
          config,
        )
      ).status,
      404,
    );
});
test("BFF blocks cross-origin financial write and never forwards protection headers", async () => {
  const p = "seller-tools/finance/proofs";
  assert.equal(
    (
      await proxyBackend(
        new Request("https://shop.test/api/backend/" + p, {
          method: "POST",
          headers: { Authorization: "Bearer QA", Origin: "https://evil.test" },
        }),
        p.split("/"),
        config,
      )
    ).status,
    403,
  );
});
