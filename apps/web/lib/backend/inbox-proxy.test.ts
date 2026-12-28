import assert from "node:assert/strict";
import { test } from "node:test";
import { proxyBackend } from "./proxy";
const roomId = "00000000-0000-4000-8000-000000000002",
  key = "00000000-0000-4000-8000-000000000004";
test("BFF rejects guest access to every inbox route before contacting upstream", async () => {
  const routes = [
    ["GET", "conversations"],
    ["POST", "conversations"],
    ["GET", `conversations/${roomId}/messages`],
    ["POST", `conversations/${roomId}/messages`],
    ["PATCH", `conversations/${roomId}/read`],
    ["GET", "notifications"],
    ["GET", "notifications/unread"],
    ["PATCH", "notifications/read"],
    ["PATCH", `notifications/${key}/read`],
  ];
  for (const [method, path] of routes) {
    let fetched = false;
    const response = await proxyBackend(
      new Request("https://enab.invalid/api/backend/inbox/" + path, { method }),
      ["inbox", ...path.split("/")],
      {
        upstream: "https://api.invalid",
        deployed: false,
        oidc: async () => undefined,
        fetch: async () => {
          fetched = true;
          return Response.json({});
        },
      },
    );
    assert.equal(response.status, 401, method + " " + path);
    assert.equal(fetched, false);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
});
