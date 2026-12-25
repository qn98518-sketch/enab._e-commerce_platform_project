import assert from "node:assert/strict";
import test from "node:test";
import {
  claimSubmission,
  reportSubmission,
  taskAssignment,
  labelDefinitions,
} from "@enab/shared/verification";
import {
  profileSchema,
  addressSchema,
  passwordChangeSchema,
} from "@enab/shared/account";
const id = "00000000-0000-4000-8000-000000000001";
test("claims require exact made-SKU scope, evidence, policy and strict fields", () => {
  const base = {
    requestId: id,
    shopId: id,
    kind: "made",
    skuId: id,
    evidenceId: id,
    summary: "Valid description",
    publishConsent: false,
    contentId: id,
  };
  assert.equal(claimSubmission.safeParse(base).success, true);
  for (const change of [
    { skuId: null },
    { kind: "owned" },
    { evidenceId: null },
    { summary: "  " },
    { actorId: id },
  ])
    assert.equal(
      claimSubmission.safeParse({ ...base, ...change }).success,
      false,
    );
});
test("reports, assignments and account inputs reject forged or incomplete payloads", () => {
  assert.equal(
    reportSubmission.safeParse({
      requestId: id,
      targetType: "claim",
      targetId: id,
      reason: "  ",
      evidenceId: null,
    }).success,
    false,
  );
  assert.equal(
    taskAssignment.safeParse({
      assigneeId: id,
      expectedAssigneeId: null,
      reason: "Independent task",
    }).success,
    true,
  );
  assert.equal(
    taskAssignment.safeParse({
      assigneeId: id,
      expectedAssigneeId: null,
      reason: " ",
    }).success,
    false,
  );
  assert.equal(
    profileSchema.safeParse({ displayName: "Name", role: "admin" }).success,
    false,
  );
  assert.equal(
    addressSchema.safeParse({
      recipient: "Name",
      phone: "1 2 3",
      city: "HCM",
      ward: "Phường A",
      detail: "Test",
    }).success,
    false,
  );
  assert.equal(
    passwordChangeSchema.safeParse({
      currentPassword: "same-password",
      password: "same-password",
    }).success,
    false,
  );
  assert.match(
    labelDefinitions.inclusive.limits,
    /không phải chứng nhận nhà nước/,
  );
  assert.equal(
    addressSchema.safeParse({
      recipient: "Name",
      phone: "0901234567",
      city: "HCM",
      ward: "Phường A",
      detail: "123 Đường A",
      label: "Nhà\u0000riêng",
    }).success,
    false,
  );
  assert.equal(
    addressSchema.safeParse({
      recipient: "Name",
      phone: "0901234567",
      city: "HCM",
      ward: "Phường A",
      detail: "123 Đường A",
      deliveryNote: "Gọi\u0000trước",
    }).success,
    false,
  );
});
