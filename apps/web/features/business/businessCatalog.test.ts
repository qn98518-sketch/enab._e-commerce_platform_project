import test from "node:test";
import assert from "node:assert/strict";
import type { Product } from "@enab/shared";
import { businessNeedsSchema } from "@enab/shared/workspace";
import {
  matchesNeed,
  filterBusinessProducts,
  businessPage,
} from "./businessCatalog";
const product = (patch: Partial<Product> = {}): Product => ({
  id: "one",
  shopId: "shop-a",
  shop: "Gian hàng A",
  category: "Thủ công",
  name: "Giỏ cói",
  description: "",
  image: "/product.webp",
  price: 10000,
  stock: 1,
  sold: 0,
  rating: 0,
  made: false,
  ...patch,
});
const filters = { need: "", category: "", verified: false, query: "" };
const claim = {
  id: "00000000-0000-4000-8000-000000000001",
  shopId: "shop-a",
  skuId: null,
  kind: "verified" as const,
  summary: "Đã xác minh",
  validFrom: "2020-01-01T00:00:00Z",
  validUntil: "2099-01-01T00:00:00Z",
};
test("B2B needs are explicit, multi-valued and independent of industry", () => {
  assert.equal(matchesNeed(product(), "gift"), false);
  assert.equal(matchesNeed(product(), ""), true);
  const tagged = product({ businessNeeds: ["gift", "event"] });
  assert.equal(matchesNeed(tagged, "gift"), true);
  assert.equal(matchesNeed(tagged, "event"), true);
  assert.equal(matchesNeed(tagged, "office"), false);
  assert.equal(businessNeedsSchema.safeParse(["gift", "gift"]).success, false);
  assert.equal(businessNeedsSchema.safeParse(["admin"]).success, false);
});
test("need AND Marketplace branch AND live shop verification AND search all compose", () => {
  const items = [
    product({ businessNeeds: ["gift", "event"], verificationClaims: [claim] }),
    product({ id: "two", businessNeeds: ["office"] }),
    product({ id: "three", category: "Công nghệ", businessNeeds: ["gift"] }),
    product({
      id: "four",
      shopId: "shop-b",
      businessNeeds: ["gift"],
      verified: true,
    }),
  ];
  const selected = {
    ...filters,
    need: "gift",
    category: "C07-02",
    verified: true,
  };
  assert.deepEqual(
    filterBusinessProducts(items, selected).map((p) => p.id),
    ["one"],
  );
  assert.deepEqual(
    filterBusinessProducts(items, { ...selected, need: "office" }).map(
      (p) => p.id,
    ),
    ["two"],
  );
  assert.deepEqual(
    filterBusinessProducts(items, { ...selected, query: "GIO COI" }).map(
      (p) => p.id,
    ),
    ["one"],
  );
  assert.equal(
    filterBusinessProducts(items, { ...selected, category: "C04" }).length,
    1,
  );
  assert.equal(
    filterBusinessProducts(items, { ...selected, query: "không tồn tại" })
      .length,
    0,
  );
});
test("verification rejects expired, foreign-shop, SKU-only and boolean claims", () => {
  for (const patch of [
    { verified: true },
    { verificationClaims: [{ ...claim, validUntil: "2020-01-02T00:00:00Z" }] },
    { verificationClaims: [{ ...claim, shopId: "foreign" }] },
    {
      verificationClaims: [
        { ...claim, skuId: "00000000-0000-4000-8000-000000000002" },
      ],
    },
    { shopId: undefined, verificationClaims: [claim] },
  ])
    assert.equal(
      filterBusinessProducts([product(patch)], { ...filters, verified: true })
        .length,
      0,
    );
});
test("pagination caps each page at 12 and clamps after results shrink", () => {
  const rows = Array.from({ length: 25 }, (_, index) => index);
  assert.deepEqual(businessPage(rows, 1).items, rows.slice(0, 12));
  assert.deepEqual(businessPage(rows, 2).items, rows.slice(12, 24));
  assert.deepEqual(businessPage(rows, 3), {
    items: [24],
    page: 3,
    pages: 3,
    from: 25,
    to: 25,
  });
  assert.equal(businessPage(rows.slice(0, 2), 3).page, 1);
  assert.deepEqual(businessPage([], 4), {
    items: [],
    page: 1,
    pages: 1,
    from: 0,
    to: 0,
  });
  assert.equal(businessPage(rows, NaN).page, 1);
});

test("gift industry uses the actual Marketplace gift branch, independent of B2B needs", () => {
  const p = product({ category: "Quà tặng", businessNeeds: ["office"] });
  assert.equal(
    filterBusinessProducts([p], { ...filters, category: "C07-01" }).length,
    1,
  );
  assert.equal(
    filterBusinessProducts([p], { ...filters, category: "C07-03" }).length,
    0,
  );
});
