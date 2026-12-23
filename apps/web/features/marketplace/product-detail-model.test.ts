import { test } from "node:test";
import assert from "node:assert/strict";
import type { Product } from "@/features/catalog/model";
import {
  detailClaims,
  detailImages,
  quantityValue,
  suggestedProducts,
} from "./product-detail-model";
const id = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const p = {
  id: "product-a",
  family: id(1),
  skuId: id(2),
  shopId: id(3),
  name: "A",
  image: "/a.webp",
  alt: "Ảnh A",
  shop: "Shop",
  category: "Thủ công",
  description: "A",
  price: 100,
  stock: 2,
  rating: 0,
  sold: 0,
  made: true,
  verified: true,
} satisfies Product;
test("labels ignore forged booleans, sibling SKU, foreign shop, expired/future or wrong-scope claims", () => {
  const base = {
    id: id(8),
    shopId: id(3),
    skuId: null,
    kind: "owned" as const,
    summary: "Public",
    validFrom: "2020-01-01",
    validUntil: "2099-01-01",
  };
  assert.deepEqual(detailClaims(p), []);
  const claims = [
    base,
    { ...base, id: id(9), kind: "made" as const, skuId: id(2) },
    { ...base, id: id(10), kind: "made" as const, skuId: id(99) },
    { ...base, id: id(11), shopId: id(99) },
    { ...base, id: id(12), validUntil: "2021-01-01" },
    { ...base, id: id(13), validFrom: "2098-01-01" },
    { ...base, id: id(14), skuId: id(2) },
  ];
  assert.deepEqual(
    detailClaims({ ...p, verificationClaims: claims }).map((c) => c.id),
    [id(8), id(9)],
  );
});
test("one image stays one truthful thumbnail and gallery removes duplicates", () => {
  assert.equal(detailImages(p).length, 1);
  assert.deepEqual(
    detailImages({
      ...p,
      images: [
        { src: p.image, alt: "Duplicate" },
        { src: "/b.webp", alt: "Ảnh B" },
      ],
    }).map((i) => i.src),
    ["/a.webp", "/b.webp"],
  );
});
test("quantity requires positive base-10 integers within current stock", () => {
  for (const value of [
    "",
    "0",
    "-1",
    "1.5",
    "1e2",
    "abc",
    "3",
    "9007199254740993",
  ])
    assert.equal(quantityValue(value, 2), null);
  assert.equal(quantityValue("2", 2), 2);
  assert.equal(quantityValue("1", 0), null);
  assert.equal(quantityValue("1000", 2000), null);
  assert.equal(quantityValue("999", 2000), 999);
});
test("recommendations exclude unpublished/suspended/current-family items, deduplicate variants and prioritize purchasable matches", () => {
  const other = (n: number, patch: Partial<Product> = {}) => ({
    ...p,
    id: "p" + n,
    family: id(20 + n),
    ...patch,
  });
  const rows = [
    other(1, { family: p.family }),
    other(2, { publicationStatus: "draft" }),
    other(3, { shopStatus: "suspended" }),
    other(4, { discontinued: true }),
    other(5, { publishedAt: "2999-01-01" }),
    other(6, { stock: 0 }),
    other(7),
    other(8, { family: id(27) }),
  ];
  assert.deepEqual(
    suggestedProducts(p, rows).map((x) => x.id),
    ["p7", "p6"],
  );
});
