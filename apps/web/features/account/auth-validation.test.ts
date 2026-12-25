import assert from "node:assert/strict";
import { test } from "node:test";
import { authFieldErrors } from "./auth-validation";
const form = (values: Record<string, string>) => {
  const data = new FormData();
  for (const [k, v] of Object.entries(values)) data.set(k, v);
  return data;
};
test("signup reports field errors for blank name, bad email, weak password and mismatch", () => {
  const errors = authFieldErrors(
    form({
      name: " ",
      email: "invalid",
      password: "short",
      confirm: "different",
    }),
    "register",
    false,
  );
  assert.deepEqual(Object.keys(errors).sort(), [
    "confirm",
    "email",
    "name",
    "password",
  ]);
  assert.deepEqual(
    authFieldErrors(
      form({
        name: "Người mua",
        email: "buyer@example.test",
        password: "a-long-passphrase",
        confirm: "a-long-passphrase",
      }),
      "register",
      false,
    ),
    {},
  );
});
test("login permits existing short passwords while signup and reset enforce the new minimum", () => {
  assert.deepEqual(
    authFieldErrors(
      form({ email: "buyer@example.test", password: "old-pass" }),
      "signin",
      false,
    ),
    {},
  );
  assert.ok(
    authFieldErrors(
      form({ password: "short", confirm: "short" }),
      "reset",
      true,
    ).password,
  );
});
test("recovery needs a valid email; reset cannot ask for a new password before code verification", () => {
  assert.deepEqual(
    authFieldErrors(form({ email: "buyer@example.test" }), "recover", false),
    {},
  );
  const errors = authFieldErrors(
    form({ email: "buyer@example.test", code: "bad" }),
    "reset",
    false,
  );
  assert.deepEqual(Object.keys(errors), ["code"]);
  assert.deepEqual(
    authFieldErrors(
      form({ email: "buyer@example.test", code: "12345678" }),
      "reset",
      false,
    ),
    {},
  );
});
