import test from "node:test";
import assert from "node:assert/strict";
import { proxyBackend } from "./proxy";
const id = "00000000-0000-4000-8000-000000000001";
const config = {
  upstream: "https://private-api.invalid",
  deployed: true,
  internalBinding: true,
  oidc: async () => undefined,
};
test("fulfilment writes require bearer and same origin; owner cannot choose arbitrary backend path", async () => {
  let called = false;
  const cfg = {
    ...config,
    fetch: async () => {
      called = true;
      return Response.json({ ok: true });
    },
  };
  assert.equal(
    (
      await proxyBackend(
        new Request(
          "https://web.invalid/api/backend/fulfilment/orders/" +
            id +
            "/transition",
          { method: "POST" },
        ),
        ["fulfilment", "orders", id, "transition"],
        cfg,
      )
    ).status,
    401,
  );
  assert.equal(
    (
      await proxyBackend(
        new Request(
          "https://web.invalid/api/backend/fulfilment/orders/" +
            id +
            "/transition",
          {
            method: "POST",
            headers: {
              Authorization: "Bearer synthetic-only",
              Origin: "https://outside.invalid",
            },
          },
        ),
        ["fulfilment", "orders", id, "transition"],
        cfg,
      )
    ).status,
    403,
  );
  assert.equal(
    (
      await proxyBackend(
        new Request("https://web.invalid/api/backend/fulfilment/payments", {
          method: "POST",
          headers: { Authorization: "Bearer synthetic-only" },
        }),
        ["fulfilment", "payments"],
        cfg,
      )
    ).status,
    404,
  );
  assert.equal(called, false);
});
test("private evidence streams only supported attachment MIME with no-store; HTML/redirect blocked", async () => {
  for (const [mime, disposition, expected] of [
    ["application/pdf", 'attachment; filename="receipt.pdf"', 200],
    ["text/html", "attachment", 503],
    ["image/png", "inline", 503],
  ] as const) {
    const r = await proxyBackend(
      new Request(
        "https://web.invalid/api/backend/fulfilment/proofs/" + id + "/file",
        { headers: { Authorization: "Bearer synthetic-only" } },
      ),
      ["fulfilment", "proofs", id, "file"],
      {
        ...config,
        fetch: async () =>
          new Response("%PDF-fixture", {
            headers: {
              "Content-Type": mime,
              "Content-Disposition": disposition,
            },
          }),
      },
    );
    assert.equal(r.status, expected);
    assert.equal(r.headers.get("Cache-Control"), "no-store");
    assert.equal(r.headers.get("X-Content-Type-Options"), "nosniff");
  }
});
