import test from "node:test";
import assert from "node:assert/strict";
import { describeGrantEvent } from "./grantEventModel";
import { cell } from "../seller/operationsModel";

const grant = { ownerId: "owner-id", helperId: "helper-id" };
const format = (action: string, details: unknown, actor_id = "owner-id") =>
  describeGrantEvent(
    {
      id: "event-id",
      kind: "workspace.delegation." + action,
      created_at: "2026-12-21T00:00:00Z",
      details,
      actor_id,
    },
    grant,
  );

test("delegation events explain who did what without exposing internal metadata", () => {
  const event = format("invited", {
    permission: "edit",
    days: 7,
    productId: "product-id",
    listingId: "listing-id",
    email: "private@example.com",
  });
  assert.deepEqual(event, {
    title: "Đã gửi lời mời hỗ trợ",
    actor: "Chủ gian hàng",
    info: "Xem và chỉnh sửa · Thời hạn 7 ngày",
    changes: [],
  });
  assert.equal(
    format("accepted", { days: 7 }, "helper-id").actor,
    "Người hỗ trợ",
  );
  assert.match(
    format("revoked", { reason: "Hết thời hạn" }).info,
    /Hết thời hạn/,
  );
  assert.match(format("invited", { permission: "view" }).info, /Chỉ xem/);
});
test("saved drafts compare edited values, including zero, without exposing media references", () => {
  const data = {
    revision: 7,
    changes: {
      stock: { before: 1, after: 0 },
      description: { before: "Cũ", after: "Mới" },
      image: { before: "image:old", after: "image:new" },
      attributes: {
        before: { size: "M", color: "Đỏ" },
        after: { size: "L", color: "Đỏ" },
      },
      unknown: { before: "private" },
    },
  };
  const e = format("saved", JSON.stringify(data), "helper-id");
  assert.deepEqual(e.changes, [
    { field: "Tồn kho", before: "1", after: "0" },
    { field: "Mô tả sản phẩm", before: "Cũ", after: "Mới" },
    { field: "Ảnh sản phẩm", before: "Đã có ảnh", after: "Đã cập nhật" },
    { field: "Thuộc tính · size", before: "M", after: "L" },
  ]);
  assert.equal(e.info, "Phiên bản 7");
  assert.equal(e.actor, "Người hỗ trợ");
});
test("missing or unrecognized metadata has a readable fallback", () => {
  for (const value of [
    null,
    42,
    "{broken",
    {},
    ["bad"],
    { changes: { name: null } },
  ])
    assert.deepEqual(format("saved", value).changes, []);
  assert.equal(format("other", { blob: "secret" }).title, "Cập nhật ủy quyền");
  assert.equal(
    cell("action", "workspace.delegation.accepted"),
    "Đã nhận lời hỗ trợ",
  );
  assert.equal(cell("entity_type", "draft_grant"), "Ủy quyền nháp");
  assert.equal(cell("action", "hold"), "Giữ hàng");
});
