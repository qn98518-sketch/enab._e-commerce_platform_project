import assert from "node:assert/strict";
import test from "node:test";
import { checkoutAccountIssue } from "./account-preflight";
test("checkout rechecks current account, address and supported payment before saving", () => {
  const recipient = {
    name: "Buyer",
    phone: "0901234567",
    city: "HCM",
    address: "Test address",
  };
  const snapshot = {
    profile: { id: "buyer" },
    availablePayments: ["cod"],
    addresses: [
      {
        id: "address",
        recipient: "Buyer",
        phone: recipient.phone,
        city: recipient.city,
        detail: recipient.address,
      },
    ],
  };
  assert.equal(
    checkoutAccountIssue(snapshot, "buyer", "address", recipient, "cod"),
    null,
  );
  assert.equal(
    checkoutAccountIssue(snapshot, "other", "address", recipient, "cod")?.kind,
    "account",
  );
  assert.equal(
    checkoutAccountIssue(
      { ...snapshot, addresses: [] },
      "buyer",
      "address",
      recipient,
      "cod",
    )?.kind,
    "address",
  );
  assert.equal(
    checkoutAccountIssue(
      snapshot,
      "buyer",
      "address",
      { ...recipient, address: "Old value" },
      "cod",
    )?.kind,
    "address",
  );
  assert.equal(
    checkoutAccountIssue(snapshot, "buyer", "address", recipient, "online")
      ?.kind,
    "payment",
  );
  assert.equal(
    checkoutAccountIssue(snapshot, "buyer", "", recipient, "cod"),
    null,
  );
});
