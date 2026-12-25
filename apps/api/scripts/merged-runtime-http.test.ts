import assert from "node:assert/strict";

async function main() {
  const api = process.env.MERGED_TEST_API ?? "http://localhost:4100";
  const web = process.env.MERGED_TEST_WEB ?? "http://localhost:3300";
  for (const base of [api, web])
    assert.ok(
      ["localhost", "127.0.0.1", "[::1]"].includes(new URL(base).hostname),
      "Only test loopback servers",
    );
  const request = async (path: string, init?: RequestInit) => {
    try {
      return await fetch(api + path, {
        ...init,
        signal: AbortSignal.timeout(15000),
      });
    } catch {
      throw new Error("HTTP request failed or timed out: " + path);
    }
  };
  assert.equal((await request("/health")).status, 200);
  const products = await (await request("/products")).json();
  assert.ok(Array.isArray(products));
  for (const product of products) {
    assert.equal(
      product.made,
      product.verificationClaims.some(
        (c: { kind: string; skuId: string }) =>
          c.kind === "made" && c.skuId === product.skuId,
      ),
    );
  }
  // The production entrypoint must not mount Minh's local-session or partner simulator.
  assert.equal((await request("/api/me")).status, 404);
  assert.equal(
    (
      await request("/api/local/partner/payment-events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
      })
    ).status,
    404,
  );
  assert.equal(
    (
      await request("/account", {
        headers: { Authorization: "Bearer " + "a".repeat(64) },
      })
    ).status,
    401,
  );
  const publicResponse = await request("/verification/public");
  assert.equal(
    publicResponse.status,
    200,
    "Public verification must be available",
  );
  const publicData = await publicResponse.json();
  assert.match(
    publicData.labels.inclusive.limits,
    /không phải chứng nhận nhà nước/,
  );
  for (const claim of publicData.claims) {
    assert.equal("evidenceId" in claim, false);
    assert.equal("submittedBy" in claim, false);
  }
  const preview = await fetch(web + "/api/checkout/preview?code=ENAB10");
  assert.equal(preview.status, 200);
  assert.equal(preview.headers.get("cache-control"), "no-store");
  const payload = await preview.json();
  assert.equal(payload.valid, true);
  assert.ok(Math.abs(Date.parse(payload.serverTime) - Date.now()) < 15000);
  assert.equal(
    (await fetch(web + "/api/checkout/preview?code=INVALID-MERGE-TEST")).status,
    409,
  );
  console.log(
    "Passed merged runtime HTTP: Supabase API, legacy-token rejection, simulator isolation, catalog/label contracts and server-clock voucher preview.",
  );
}
main().catch((error) => {
  console.error(
    error instanceof Error ? error.message : "Merged runtime HTTP failed",
  );
  process.exitCode = 1;
});
