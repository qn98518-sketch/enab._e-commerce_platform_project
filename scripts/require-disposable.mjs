import assert from "node:assert/strict";
assert.equal(
  process.env.ENAB_DISPOSABLE,
  "1",
  "Use a disposable local demo with ENAB_DISPOSABLE=1",
);
for (const url of [
  process.env.APP_URL,
  process.env.DEMO_API_URL,
  process.env.DATABASE_URL,
].filter(Boolean)) {
  assert.ok(
    ["localhost", "127.0.0.1"].includes(new URL(url).hostname),
    "Demo tests require local URLs",
  );
}
