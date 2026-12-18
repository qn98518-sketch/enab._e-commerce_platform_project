import assert from "node:assert/strict";
import { test } from "node:test";
import {
  registrationOutcome,
  registrationPending,
  registrationUnavailable,
} from "./registration";

test("obfuscated existing account cannot be reported as a new signup", () => {
  assert.throws(
    () =>
      registrationOutcome({
        data: { user: { identities: [] }, session: null },
        error: null,
      }),
    { message: registrationUnavailable },
  );
  for (const code of ["user_already_exists", "email_exists"])
    assert.throws(
      () =>
        registrationOutcome({
          data: { user: null, session: null },
          error: { code },
        }),
      { message: registrationUnavailable },
    );
});
test("a pending signup does not promise that the address is new or mail was delivered", () => {
  assert.equal(
    registrationOutcome({
      data: { user: { identities: [{ id: "email-identity" }] }, session: null },
      error: null,
    }),
    "confirmation",
  );
  assert.match(registrationPending, /Nếu email đủ điều kiện/);
  assert.equal(
    registrationOutcome({ data: { user: {}, session: {} }, error: null }),
    "signed-in",
  );
});
test("rate limits and mailer failures are visible, never treated as signup success or leaked provider data", () => {
  assert.throws(
    () =>
      registrationOutcome({
        data: { user: null, session: null },
        error: { status: 429 },
      }),
    /quá nhiều yêu cầu/,
  );
  assert.throws(
    () =>
      registrationOutcome({
        data: { user: null, session: null },
        error: { status: 500, code: "smtp_failure" },
      }),
    /Chưa thể đăng ký/,
  );
  assert.throws(
    () =>
      registrationOutcome({ data: { user: null, session: null }, error: null }),
    /Chưa thể đăng ký/,
  );
});
