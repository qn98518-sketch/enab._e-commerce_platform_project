import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { adminScreens } from "@enab/shared/admin";
import { recordLinks, adminSection, relatedScreens } from "./navigation";
import { reviewReason } from "./review-reason";
const id = randomUUID(),
  other = randomUUID();
test("Cuog bookmarks resolve every screen and preserve old aliases", () => {
  for (const s of adminScreens) assert.equal(adminSection(s.id), s.id);
  assert.equal(adminSection("constructor"), null);
  assert.equal(adminSection("fulfilment"), "fulfillment");
});
test("Related records only link authorized screens and carry the exact parent key", () => {
  const screens = adminScreens.filter((s) =>
    ["shipments", "order-items", "orders", "carriers"].includes(s.id),
  );
  const links = recordLinks("shipments", { id, order_id: other }, screens);
  assert.deepEqual(links.map((l) => l.href).sort(), [
    "/admin?section=order-items&ref=" + other,
    "/admin?section=orders&ref=" + other,
  ]);
  assert.deepEqual(
    relatedScreens(
      screens.find((s) => s.id === "shipments")!,
      screens,
    ).map((s) => s.id),
    ["orders", "carriers"],
  );
});
test("Review decision preserves evidence and rejects unverified approval and blank supplements", () => {
  const data = new FormData();
  data.set("reason", "Đã kiểm tra tài liệu");
  data.set("verified", "Không đạt");
  assert.throws(() => reviewReason(data));
  data.set("verified", "Đạt");
  assert.match(reviewReason(data), /Kết quả: Đạt/);
  data.delete("verified");
  data.set("missing", "   ");
  assert.throws(() => reviewReason(data));
  data.set("missing", "Giấy ủy quyền");
  assert.match(reviewReason(data), /Giấy ủy quyền/);
});
