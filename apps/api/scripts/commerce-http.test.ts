import assert from "node:assert/strict";

async function main() {
  const base = process.env.COMMERCE_HTTP_BASE ?? "http://127.0.0.1:4021";
  assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):\d+$/);
  const id = "00000000-0000-4000-8000-000000000001";
  const paths = [
    ["GET", "cart"],
    ["POST", "cart/items"],
    ["POST", "cart/price"],
    ["PATCH", `cart/items/${id}`],
    ["DELETE", `cart/items/${id}`],
    ["POST", "quotes"],
    ["POST", "checkouts"],
    ["GET", `checkouts/${id}`],
    ["GET", "orders"],
    ["POST", `orders/${id}/cancel`],
  ];
  const health = await fetch(base + "/health", {
    signal: AbortSignal.timeout(15000),
  });
  assert.equal(health.status, 200, "New API must pass database readiness");
  await Promise.all(
    paths.flatMap(([method, path]) =>
      [false, true].map(async (invalidToken) => {
        const response = await fetch(base + "/commerce/" + path, {
          method,
          headers: {
            "Content-Type": "application/json",
            "x-user-id": id,
            "x-role": "admin",
            ...(invalidToken
              ? { Authorization: "Bearer not-a-valid-session" }
              : {}),
          },
          ...(method !== "GET" ? { body: "{}" } : {}),
          signal: AbortSignal.timeout(15000),
        });
        assert.equal(
          response.status,
          401,
          `${method} ${path} ${invalidToken ? "invalid" : "guest"}`,
        );
        assert.equal(response.headers.get("cache-control"), "no-store");
        await response.body?.cancel();
      }),
    ),
  );
  console.log(
    "Commerce HTTP passed: healthy API and all 10 routes reject guest/invalid token and spoofed identity headers (20 checks), no-store.",
  );
}
main().catch(() => {
  console.error("Commerce HTTP check failed; no credentials logged.");
  process.exitCode = 1;
});
