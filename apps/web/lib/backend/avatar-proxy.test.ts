import assert from "node:assert/strict";
import test from "node:test";
import { proxyBackend } from "./proxy";
const origin = "https://enab.example.invalid";
function req(method: string, headers: Record<string, string> = {}) {
  return new Request(origin + "/api/backend/account/avatar", {
    method,
    headers: {
      Authorization: "Bearer synthetic-only",
      Origin: origin,
      ...headers,
    },
    ...(method === "POST"
      ? { body: JSON.stringify({ mimeType: "image/png", dataBase64: "aaaa" }) }
      : {}),
  });
}
test("avatar proxy permits authenticated same-origin POST/DELETE and rejects guest/cross-origin/arbitrary user paths", async () => {
  let calls = 0;
  const config = {
    upstream: "http://127.0.0.1:4000",
    deployed: false,
    oidc: async () => undefined,
    fetch: async () => {
      calls++;
      return Response.json({ avatarUrl: null });
    },
  };
  assert.equal(
    (
      await proxyBackend(
        req("POST", { "Content-Type": "application/json" }),
        ["account", "avatar"],
        config,
      )
    ).status,
    200,
  );
  assert.equal(
    (await proxyBackend(req("DELETE"), ["account", "avatar"], config)).status,
    200,
  );
  assert.equal(
    (
      await proxyBackend(
        req("POST", {
          Origin: "https://outside.invalid",
          "Content-Type": "application/json",
        }),
        ["account", "avatar"],
        config,
      )
    ).status,
    403,
  );
  const guest = req("DELETE");
  guest.headers.delete("Authorization");
  assert.equal(
    (await proxyBackend(guest, ["account", "avatar"], config)).status,
    401,
  );
  assert.equal(
    (
      await proxyBackend(
        req("POST", { "Content-Type": "image/svg+xml" }),
        ["account", "avatar"],
        config,
      )
    ).status,
    415,
  );
  assert.equal(
    (
      await proxyBackend(
        req("GET"),
        ["account", "avatar", "untrusted-user-id"],
        config,
      )
    ).status,
    404,
  );
  assert.equal(calls, 2);
});
