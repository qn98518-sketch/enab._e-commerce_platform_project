import { Action, permits, state } from "../src/seller/grant";
import { configSchema } from "../src/config";
const pending = {
  acceptedAt: null,
  expiresAt: null,
  revokedAt: null,
  completedAt: null,
  inviteUntil: new Date(1000),
};
const active = {
  ...pending,
  acceptedAt: new Date(999),
  expiresAt: new Date(2000),
};
it("expires invitations and access at the exact boundary", () => {
  expect(state(pending, 999)).toBe("pending");
  expect(state(pending, 1000)).toBe("expired");
  expect(state(active, 1000)).toBe("active");
  expect(state(active, 2000)).toBe("expired");
});
it("retains the terminal reason after time passes", () => {
  expect(state({ ...active, revokedAt: new Date(1200) }, 3000)).toBe("revoked");
  expect(state({ ...active, completedAt: new Date(1200) }, 3000)).toBe(
    "completed",
  );
});
it("only permits edits for edit grants", () => {
  expect(permits("view", "draft.read")).toBe(true);
  expect(permits("view", "draft.edit")).toBe(false);
  expect(permits("edit", "draft.read")).toBe(true);
  expect(permits("edit", "draft.edit")).toBe(true);
});
const restricted: Action[] = [
  "draft.submit",
  "draft.publish",
  "draft.complete",
  "delegation.create",
  "orders.read",
  "finance.read",
  "payout.update",
];
it.each(restricted)("denies %s to both helper scopes", (action) => {
  expect(permits("view", action)).toBe(false);
  expect(permits("edit", action)).toBe(false);
});
it("accepts configurable durations and rejects unsafe values", () => {
  const settings = {
    NODE_ENV: "test",
    WEB_ORIGIN: "http://localhost:3000",
    API_PASSWORD: "x".repeat(32),
    GRANT_DAYS: "2,14",
    INVITE_HOURS: "6",
  };
  expect(configSchema.parse(settings).GRANT_DAYS).toEqual([2, 14]);
  for (const invalid of ["0", "1,", "-1", "1.2", "366", "invalid"])
    expect(
      configSchema.safeParse({ ...settings, GRANT_DAYS: invalid }).success,
    ).toBe(false);
});
