import assert from "node:assert/strict";
import { test } from "node:test";
import type { Session } from "@supabase/supabase-js";
import { rememberRecovery, hasRecovery, clearRecovery } from "./recovery";
test("recovery state survives reads and rejects another user, corrupt data and expiry", () => {
  const entries = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      setItem: (k: string, v: string) => entries.set(k, v),
      getItem: (k: string) => entries.get(k) ?? null,
      removeItem: (k: string) => entries.delete(k),
    },
  });
  Object.defineProperty(globalThis, "window", {
    configurable: true,
    value: new EventTarget(),
  });
  rememberRecovery({
    user: { id: "user-a" },
    expires_at: Math.floor(Date.now() / 1000) + 3600,
  } as Session);
  assert.equal(hasRecovery("user-a"), true);
  assert.equal(hasRecovery("user-a"), true);
  assert.equal(hasRecovery("user-b"), false);
  rememberRecovery({
    user: { id: "user-a" },
    expires_at: Math.floor(Date.now() / 1000) - 1,
  } as Session);
  assert.equal(hasRecovery("user-a"), false);
  entries.set("enab.password-recovery", "bad json");
  assert.equal(hasRecovery("user-a"), false);
  clearRecovery();
  assert.equal(hasRecovery("user-a"), false);
});
