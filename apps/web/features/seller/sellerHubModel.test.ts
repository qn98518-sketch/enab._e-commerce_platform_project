import test from "node:test";
import assert from "node:assert/strict";
import {
  sellerHref,
  sellerSection,
  sellerShop,
  sellerSubject,
} from "./sellerHubModel";
const shops = [
  { id: "one", name: "Cá nhân", subjectType: "individual" as const },
  { id: "two", name: "Doanh nghiệp", subjectType: "organization" as const },
];
test("shop chooser resolves exact server-owned scope and rejects stale/foreign selection", () => {
  assert.equal(sellerShop(shops, null).shop?.id, "one");
  assert.equal(sellerShop(shops, "two").shop?.id, "two");
  assert.deepEqual(sellerShop(shops, "foreign"), {
    shop: undefined,
    invalid: true,
  });
  assert.deepEqual(sellerShop([], "one"), { shop: undefined, invalid: true });
  assert.equal(sellerShop(shops.slice(0, 1), "two").invalid, true);
});
test("switch links reset prior order/draft/reviewer state and encode shop identifiers", () => {
  const u = new URL(sellerHref("shop&role=admin"), "https://example.test");
  assert.equal(u.pathname, "/seller");
  assert.equal(u.searchParams.get("shopId"), "shop&role=admin");
  assert.equal(u.searchParams.has("role"), false);
  assert.deepEqual([...u.searchParams.keys()].sort(), ["section", "shopId"]);
  assert.equal(u.searchParams.get("section"), "overview");
});
test("unknown sections and subject types do not invent privileges or organization identity", () => {
  assert.equal(sellerSection("admin"), "overview");
  assert.equal(sellerSection("finance"), "finance");
  assert.equal(sellerSubject(undefined), "Gian hàng của bạn");
  assert.equal(sellerSubject("organization"), "Tổ chức / doanh nghiệp");
  assert.equal(sellerSubject("representative"), "Đại diện hợp pháp");
});
