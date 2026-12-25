import assert from "node:assert/strict";
import { test } from "node:test";
import { authRedirect } from "./redirects";
test("email links use the configured stable site instead of a protected ephemeral preview", () => {
  assert.equal(
    authRedirect(
      "signin",
      "https://preview.invalid",
      "https://public-test.invalid",
    ),
    "https://public-test.invalid/account?view=signin",
  );
  assert.equal(
    authRedirect(
      "reset",
      "https://preview.invalid",
      "https://public-test.invalid",
    ),
    "https://public-test.invalid/account?view=reset",
  );
  assert.equal(
    authRedirect("signin", "http://localhost:3000"),
    "http://localhost:3000/account?view=signin",
  );
});
test("invalid callback origins fail closed instead of silently redirecting elsewhere", () => {
  for (const site of [
    "https://user:pass@site.invalid",
    "https://site.invalid/other",
    "https://site.invalid?next=x",
    "http://site.invalid",
    "https://site.invalid#token",
  ])
    assert.throws(() =>
      authRedirect("signin", "https://preview.invalid", site),
    );
});
