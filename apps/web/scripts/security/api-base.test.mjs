import assert from "node:assert/strict";
import test from "node:test";
import { validateApiBase } from "../../lib/api-origin.mjs";
test("API base cannot select the unimplemented same-origin proxy or leak credentials", () => {
  for (const good of [
    undefined,
    "",
    "http://localhost:4100",
    "http://127.0.0.1:4100",
    "https://api.example.test/v1",
  ])
    assert.doesNotThrow(() => validateApiBase(good));
  for (const bad of [
    "/api",
    "/api/",
    "http://api.example.test",
    "https://user:password@example.test",
    "https://example.test?key=x",
    "https://example.test/#x",
    "https://example.test\\path",
    "javascript:alert(1)",
  ])
    assert.throws(() => validateApiBase(bad));
});
