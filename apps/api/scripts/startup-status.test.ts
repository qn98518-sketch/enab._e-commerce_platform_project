import assert from "node:assert/strict";
import test from "node:test";
import { startupFailureSummary } from "../src/startup-status";
test("startup diagnostics identify missing configuration without printing any values", () => {
  assert.match(
    startupFailureSummary(
      new Error("DATABASE_URL is required"),
      "configuration",
    ),
    /MISSING_DATABASE_URL/,
  );
  const secret = "postgresql://private:PRIVATE_PASSWORD@private.example/db";
  const result = startupFailureSummary(
    { message: secret, cause: { code: "28P01", message: secret } },
    "schema-version",
  );
  assert.match(result, /schema-version; 28P01/);
  assert.equal(result.includes("private"), false);
  assert.equal(result.includes("PRIVATE_PASSWORD"), false);
});
test("unknown errors and malformed diagnostic codes stay redacted", () => {
  const result = startupFailureSummary(
    { code: "password=PRIVATE_PASSWORD", message: "PRIVATE_PASSWORD" },
    "application",
  );
  assert.match(result, /UNCLASSIFIED_STARTUP_ERROR/);
  assert.equal(result.includes("PRIVATE_PASSWORD"), false);
});
