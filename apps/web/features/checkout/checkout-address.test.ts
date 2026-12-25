import assert from "node:assert/strict";
import { test } from "node:test";
import {
  checkoutInput,
  recipientSchema,
  recipientAddress,
} from "@enab/shared/checkout";
import { checkoutAddressPlan, recipientFromAddress } from "./checkout-address";
const saved = {
  id: "00000000-0000-4000-8000-000000000001",
  recipient: "Người mua",
  phone: "0900000000",
  city: "Hà Nội",
  ward: "Phường A",
  detail: "12 Đường B",
  label: "Nhà",
  deliveryNote: "Gọi trước",
  isDefault: true,
};
test("unchanged saved address stays bound; edits for this order never mutate the address book", () => {
  const recipient = recipientFromAddress(saved);
  assert.deepEqual(
    checkoutAddressPlan([saved], saved.id, recipient, false, true),
    { addressId: saved.id },
  );
  const changed = { ...recipient, phone: "0911111111", ward: "Phường C" };
  assert.deepEqual(
    checkoutAddressPlan([saved], saved.id, changed, false, true),
    { addressId: undefined },
  );
  assert.equal(saved.ward, "Phường A");
  assert.equal(saved.phone, "0900000000");
});
test("explicit update targets exactly the selected saved row and retains address notes", () => {
  const changed = { ...recipientFromAddress(saved), address: "99 Đường D" };
  const plan = checkoutAddressPlan([saved], saved.id, changed, true, true);
  assert.equal(plan.mutation?.method, "PATCH");
  assert.equal(plan.mutation?.path, "/addresses/" + saved.id);
  assert.deepEqual(plan.mutation?.input, {
    recipient: saved.recipient,
    phone: saved.phone,
    city: saved.city,
    ward: saved.ward,
    detail: changed.address,
    label: saved.label,
    deliveryNote: saved.deliveryNote,
    isDefault: true,
  });
  assert.equal(
    checkoutAddressPlan(
      [saved],
      saved.id,
      recipientFromAddress(saved),
      true,
      true,
    ).mutation,
    undefined,
  );
});
test("new address is optional to save; making it default is an explicit persisted choice", () => {
  const r = recipientFromAddress(saved);
  assert.deepEqual(checkoutAddressPlan([], "", r, false, true), {
    addressId: undefined,
  });
  const m = checkoutAddressPlan([], "", r, true, false).mutation;
  assert.equal(m?.method, "POST");
  assert.equal(m?.input.isDefault, false);
  assert.equal(
    checkoutAddressPlan([], "", r, true, true).mutation?.input.isDefault,
    true,
  );
});
test("deleted/foreign selected IDs and incomplete delivery details cannot be silently saved", () => {
  assert.throws(
    () =>
      checkoutAddressPlan(
        [],
        saved.id,
        recipientFromAddress(saved),
        true,
        true,
      ),
    /chọn lại/,
  );
  assert.throws(() =>
    checkoutAddressPlan(
      [],
      "",
      { ...recipientFromAddress(saved), ward: "" },
      true,
      false,
    ),
  );
  const base = {
    source: "personal",
    recipient: recipientFromAddress(saved),
    delivery: "standard",
    method: "cod",
  };
  assert.equal(checkoutInput.safeParse(base).success, true);
  for (const ward of [undefined, "", " ", "A\u0000B"]) {
    const parsed = checkoutInput.safeParse({
      ...base,
      recipient: { ...base.recipient, ward },
    });
    assert.equal(parsed.success, false);
    if (!parsed.success)
      assert.ok(
        parsed.error.issues.some((i) => i.path.join(".") === "recipient.ward"),
      );
  }
});
test("historical recipients render without a ward and current snapshots do not follow later edits", () => {
  const old = {
    name: "Old",
    phone: "0900000000",
    city: "Hà Nội",
    address: "Old road",
  };
  assert.equal(recipientSchema.safeParse(old).success, true);
  assert.equal(recipientAddress(old), "Old road, Hà Nội");
  const snapshot = recipientFromAddress(saved),
    mutable = { ...saved };
  mutable.detail = "Changed later";
  mutable.ward = "Changed ward";
  assert.equal(recipientAddress(snapshot), "12 Đường B, Phường A, Hà Nội");
});
