import assert from "node:assert/strict";
import test from "node:test";
import {proxyBackend} from "./proxy";
const id="00000000-0000-4000-8000-000000000001";
test("public content is allowlisted; all private workspace routes require bearer and reject cross-site writes", async () => {
  const config = {
    upstream: "https://api.example.test",
    deployed: false,
    oidc: async () => undefined,
    fetch: async () => Response.json([]),
  };
  for (const path of [
    "capabilities",
    "bootstrap",
    "tickets",
    "drafts",
    "payout-settings",
    "policies/drafts",
    "preferences/history",
    "seller-applications/" + id + "/evidence",
  ]) {
    const res = await proxyBackend(
      new Request("https://shop.test/api/backend/workspace/" + path),
      ["workspace", ...path.split("/")],
      config,
    );
    assert.equal(res.status, 401, path);
  }
  for (const path of ["policies", "categories", "help/articles"]) {
    const res = await proxyBackend(
      new Request("https://shop.test/api/backend/workspace/" + path),
      ["workspace", ...path.split("/")],
      config,
    );
    assert.equal(res.status, 200, path);
  }
  const res = await proxyBackend(
    new Request("https://shop.test/api/backend/workspace/tickets", {
      method: "POST",
      headers: { Authorization: "Bearer fixture", Origin: "https://evil.test" },
    }),
    ["workspace", "tickets"],
    config,
  );
  assert.equal(res.status, 403);
  assert.equal(
    (
      await proxyBackend(
        new Request("https://shop.test/api/backend/workspace/admin"),
        ["workspace", "admin"],
        config,
      )
    ).status,
    404,
  );
});
test("saving a voucher requires a signed-in buyer and same-origin POST", async () => {
  const path = ["workspace", "preferences", "vouchers", id];
  const url = "https://shop.test/api/backend/" + path.join("/");
  for (const [origin, signedIn, status] of [
    ["https://shop.test", false, 401],
    ["https://evil.test", true, 403],
    ["https://shop.test", true, 200],
  ] as const) {
    const headers = new Headers({ Origin: origin });
    if (signedIn) headers.set("Authorization", "Bearer fixture");
    const response = await proxyBackend(
      new Request(url, { method: "POST", headers }),
      path,
      {
        upstream: "https://api.test",
        deployed: false,
        oidc: async () => undefined,
        fetch: async () => Response.json({ ok: true }),
      },
    );
    assert.equal(response.status, status);
  }
});
test("proxy only streams published WebP media, never public PDF or arbitrary private binary", async () => {
  for (const [mime, status] of [
    ["image/webp", 200],
    ["application/pdf", 503],
    ["text/html", 503],
  ] as const) {
    const res = await proxyBackend(
      new Request("https://shop.test/api/backend/workspace/media/" + id),
      ["workspace", "media", id],
      {
        upstream: "https://api.test",
        deployed: false,
        oidc: async () => undefined,
        fetch: async () =>
          new Response("fixture", { headers: { "Content-Type": mime } }),
      },
    );
    assert.equal(res.status, status);
  }
});
