import assert from "node:assert/strict";
async function main() {
  const base = process.env.ACCOUNT_TEST_API ?? "http://localhost:4000";
  const id = "00000000-0000-4000-8000-000000000001";
  const routes = [
    ["GET", "/account"],
    ["PATCH", "/account/profile"],
    ["POST", "/account/email"],
    ["POST", "/account/password"],
    ["POST", "/account/addresses"],
    ["PATCH", "/account/addresses/" + id],
    ["DELETE", "/account/addresses/" + id],
    ["PATCH", "/account/payment"],
    ["PATCH", "/account/payment/" + id],
    ["DELETE", "/account/payment/" + id],
    ["PATCH", "/account/preferences"],
    ["POST", "/account/consent"],
    ["PATCH", "/account/notifications"],
  ];
  for (const [method, path] of routes) {
    const response = await fetch(base + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "GET" ? {} : { body: "{}" }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(response.status, 401, method + " " + path);
    assert.equal(response.headers.get("cache-control"), "no-store");
  }
  const invalid = await fetch(base + "/account", {
    headers: { Authorization: "Bearer invalid.token.value" },
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(invalid.status, 401);
  console.log(
    "Passed 13 protected routes, no-store headers and invalid-token rejection via HTTP.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
