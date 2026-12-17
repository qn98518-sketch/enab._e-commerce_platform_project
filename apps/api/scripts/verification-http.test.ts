import assert from "node:assert/strict";
async function main() {
  const base = process.env.VERIFICATION_TEST_API ?? "http://localhost:4000",
    id = "00000000-0000-4000-8000-000000000001";
  const routes = [
    ["POST", "/evidence"],
    ["GET", "/evidence/" + id],
    ["GET", "/seller/" + id],
    ["POST", "/claims"],
    ["PATCH", "/claims/" + id + "/withdraw"],
    ["POST", "/claims/" + id + "/consent"],
    ["POST", "/reports"],
    ["GET", "/reports"],
    ["GET", "/review"],
    ["PATCH", "/claims/" + id + "/review"],
    ["PATCH", "/reports/" + id + "/review"],
    ["PATCH", "/tasks/claim/" + id + "/assignment"],
    ["PATCH", "/tasks/report/" + id + "/assignment"],
  ];
  for (const [method, path] of routes) {
    const r = await fetch(base + "/verification" + path, {
      method,
      headers: { "Content-Type": "application/json" },
      ...(method === "GET" ? {} : { body: "{}" }),
      signal: AbortSignal.timeout(15000),
    });
    assert.equal(r.status, 401, method + path);
  }
  const r = await fetch(base + "/verification/public");
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("cache-control"), "no-store");
  const data = await r.json();
  assert.ok(Array.isArray(data.claims));
  assert.ok(Array.isArray(data.shops));
  assert.ok(data.policy.id);
  for (const c of data.claims) {
    assert.ok(Date.parse(c.validUntil) > Date.now());
    assert.equal("evidenceId" in c, false);
    assert.equal("submittedBy" in c, false);
    assert.equal("reviewedBy" in c, false);
  }
  const products = await (await fetch(base + "/products?made=1")).json();
  assert.ok(Array.isArray(products));
  for (const p of products) {
    assert.equal(p.made, true);
    assert.ok(
      p.verificationClaims.some(
        (c: { kind: string; skuId: string }) =>
          c.kind === "made" && c.skuId === p.skuId,
      ),
    );
  }
  // A payload over Express's default 100 KB must reach the auth guard; the upload limit is 3 MB.
  const oversized = await fetch(base + "/verification/evidence", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ base64: "A".repeat(150000) }),
  });
  assert.equal(oversized.status, 401);
  console.log(
    "Passed verification HTTP: 13 guarded routes, public definitions/consent, no private evidence/identity in public claims, exact-SKU made filter, 3 MB parser configuration.",
  );
}
main().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
