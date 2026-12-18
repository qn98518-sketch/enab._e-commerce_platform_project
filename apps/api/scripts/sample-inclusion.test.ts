import { test } from "node:test";
import assert from "node:assert/strict";
import { publicSampleGroups } from "../src/sample-inclusion";
const row = {
  id: "sample-shop",
  name: "Gian hàng mẫu",
  is_sample: true,
  product_ids: ["public-sku"],
  preview: {
    version: 1,
    groups: [
      {
        kind: "made",
        productIds: ["public-sku", "foreign-or-hidden-sku", "public-sku"],
      },
    ],
  },
};
test("sample groups expose only own public products and never create claims", () => {
  assert.deepEqual(publicSampleGroups([row]), [
    {
      kind: "made",
      shopId: "sample-shop",
      shopName: "Gian hàng mẫu",
      productIds: ["public-sku"],
    },
  ]);
});
test("non-sample shops and malformed or unofficial kinds fail closed", () => {
  assert.deepEqual(publicSampleGroups([{ ...row, is_sample: false }]), []);
  assert.deepEqual(
    publicSampleGroups([
      {
        ...row,
        preview: {
          version: 1,
          groups: [{ kind: "verified", productIds: ["public-sku"] }],
        },
      },
    ]),
    [],
  );
  assert.deepEqual(publicSampleGroups([{ ...row, product_ids: [] }]), []);
  assert.deepEqual(publicSampleGroups([{ ...row, preview: null }]), []);
});
