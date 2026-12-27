import test from "node:test";
import assert from "node:assert/strict";
import { accountReturnTo } from "./account-return";
const id = "00000000-0000-4000-8000-000000000001";
test("resumes only known private workspaces and preserves the exact helper invitation", () => {
  for (const path of [
    "/seller",
    "/seller?section=overview",
    "/seller?shopId=" + id,
    "/seller?section=overview&shopId=" + id,
    "/seller?section=helper&incoming=1&invite=" + id,
    "/seller?section=finance",
    "/seller?section=claims",
    "/seller?section=service",
    "/seller?section=orders&order=" + id,
    "/admin",
    "/admin?section=roles",
    "/admin?section=orders&ref=" + id,
    "/admin?section=seller-app&shopId=" + id,
    "/admin?section=finance",
    "/support?ticket=" + id,
    "/review?shopId=" + id,
    "/wallet",
    "/cart?code=ENAB10",
  ])
    assert.equal(accountReturnTo(path), path);
});
test("rejects external, ambiguous, unknown and forged workspace return paths", () => {
  for (const path of [
    null,
    "//evil.test",
    "https://evil.test",
    "/\\evil.test",
    "/seller?section=helper&incoming=1&invite=wrong",
    "/seller?section=helper&invite=" + id,
    "/seller?section=finance&next=//evil.test",
    "/seller?next=//evil.test",
    "/seller?section=",
    "/seller?section=admin",
    "/seller?shopId=wrong",
    "/seller?shopId=" + id + "&shopId=" + id,
    "/seller?section=finance&section=helper",
    "/admin?section=unknown",
    "/admin?section=roles&role=system",
    "/admin?section=roles&shopId=" + id,
    "/admin?section=orders&ref=bad",
    "/admin?section=orders&section=staff",
    "/seller?section=helper#outside",
    "/api/backend/seller-tools/finance",
    "/support?queue=all",
    "/review?shopId=wrong",
  ])
    assert.equal(accountReturnTo(path), null, String(path));
});

test("seller admission return keeps only a validated application and step", () => {
  const id = "00000000-0000-4000-8000-000000000001";
  assert.equal(
    accountReturnTo("/seller?section=onboarding&application=" + id + "&step=3"),
    "/seller?section=onboarding&application=" + id + "&step=3",
  );
  for (const p of [
    "/seller?section=onboarding&application=other",
    "/seller?section=onboarding&step=9",
    "/seller?section=onboarding&role=admin",
  ])
    assert.equal(accountReturnTo(p), null);
});
