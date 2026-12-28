import assert from "node:assert/strict";
import test from "node:test";
import type { PublicClaim } from "@enab/shared/verification";
import type { Product } from "@/features/catalog/model";
import {
  buildBenefitDirectoryModel,
  buildOwnedDirectoryModel,
  INCLUSIVE_PAGE_SIZE,
  paginateSection,
  sectionPageHref,
  type InclusiveVerificationSource,
} from "./inclusiveDirectoryModel";

const NOW = Date.parse("2026-12-28T06:00:00.000Z");
const PAST = "2026-01-01T00:00:00.000Z";
const FUTURE = "2027-06-01T00:00:00.000Z";
const EXPIRED = "2026-11-01T00:00:00.000Z";

function makeProduct(overrides: Partial<Product>): Product {
  return {
    id: "prod-1",
    name: "Sản phẩm thử nghiệm",
    price: 50000,
    image: "/craft.jpg",
    shop: "Gian hàng A",
    shopId: "shop-a",
    category: "Thủ công",
    description: "Mô tả sản phẩm",
    stock: 10,
    rating: 5,
    sold: 2,
    made: false,
    ...overrides,
  };
}

function makeClaim(overrides: Partial<PublicClaim>): PublicClaim {
  return {
    id: "00000000-0000-4000-8000-000000000001",
    shopId: "shop-a",
    skuId: null,
    kind: "owned",
    summary: "Đã duyệt hợp lệ",
    validFrom: PAST,
    validUntil: FUTURE,
    ...overrides,
  };
}

test("owned directory groups shops strictly with their own sellable products and excludes expired/wrong-scope claims", () => {
  const source: InclusiveVerificationSource = {
    claims: [
      makeClaim({ id: "00000000-0000-4000-8000-000000000001", shopId: "shop-owned", kind: "owned" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000002", shopId: "shop-expired", kind: "owned", validUntil: EXPIRED }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000003", shopId: "shop-benefit", kind: "benefit" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000004", shopId: "shop-sku", kind: "owned", skuId: "00000000-0000-4000-8000-000000000099" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000005", shopId: "shop-empty", kind: "owned" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000006", shopId: "shop-suspended", kind: "owned" }),
    ],
    shops: [
      { id: "shop-owned", name: "Xưởng Thủ Công Minh", description: "Gian hàng NKT làm chủ", logo: "/logo-minh.png" },
      { id: "shop-expired", name: "Gian hàng hết hạn", description: "Hết hạn" },
      { id: "shop-benefit", name: "DN Vì NKT", description: "Không phải owned" },
      { id: "shop-sku", name: "Sai phạm vi SKU", description: "Sai phạm vi" },
      { id: "shop-empty", name: "Gian hàng chưa có SP", description: "Chưa đăng bán" },
      { id: "shop-suspended", name: "Gian hàng tạm ngưng", description: "Tạm ngưng" },
    ],
    sampleGroups: [],
  };

  const products: Product[] = [
    makeProduct({ id: "p-1", shopId: "shop-owned", shop: "Xưởng Thủ Công Minh", name: "Túi đan tay" }),
    makeProduct({ id: "p-2", shopId: "shop-owned", shop: "Xưởng Thủ Công Minh", name: "Ngừng bán", discontinued: true }),
    makeProduct({ id: "p-3", shopId: "shop-benefit", shop: "DN Vì NKT", name: "SP khác shop" }),
    makeProduct({ id: "p-4", shopId: "shop-suspended", shop: "Gian hàng tạm ngưng", shopStatus: "suspended" }),
  ];

  const model = buildOwnedDirectoryModel(source, products, NOW);
  assert.equal(model.verifiedShopCount, 2);
  assert.equal(model.verifiedProductCount, 1);
  assert.equal(model.hasSampleData, false);
  assert.equal(model.isEmpty, false);
  assert.deepEqual(
    model.verifiedGroups.map((g) => ({
      shopId: g.shopId,
      productIds: g.products.map((p) => p.id),
      isSample: g.isSample,
    })),
    [
      { shopId: "shop-owned", productIds: ["p-1"], isSample: false },
      { shopId: "shop-empty", productIds: [], isSample: false },
    ],
  );
});

test("owned directory separates sample groups cleanly and reports empty state when nothing qualifies", () => {
  const sampleOnly: InclusiveVerificationSource = {
    claims: [],
    shops: [],
    sampleGroups: [
      {
        kind: "owned",
        shopId: "sample-shop",
        shopName: "Gian hàng mẫu enab.",
        productIds: ["s-1", "s-2", "missing-id"],
      },
      {
        kind: "benefit",
        shopId: "sample-shop",
        shopName: "Gian hàng mẫu enab.",
        productIds: ["s-3"],
      },
    ],
  };

  const products: Product[] = [
    makeProduct({
      id: "s-1",
      shopId: "sample-shop",
      shop: "Gian hàng mẫu enab.",
      shopBio: "Gian hàng dữ liệu mẫu phục vụ trải nghiệm enab.",
      name: "Móc khóa Nazarbattu",
      price: 28000,
    }),
    makeProduct({
      id: "s-2",
      shopId: "sample-shop",
      shop: "Gian hàng mẫu enab.",
      name: "Chậu hoa hướng dương trang trí",
      price: 113000,
    }),
    makeProduct({
      id: "s-3",
      shopId: "sample-shop",
      shop: "Gian hàng mẫu enab.",
      name: "Dây buộc tóc scrunchie nhiều màu",
      price: 37000,
    }),
  ];

  const model = buildOwnedDirectoryModel(sampleOnly, products, NOW);
  assert.equal(model.verifiedShopCount, 0);
  assert.equal(model.sampleShopCount, 1);
  assert.equal(model.sampleProductCount, 2);
  assert.equal(model.hasSampleData, true);
  assert.equal(model.isEmpty, false);
  assert.equal(model.sampleGroups[0]?.isSample, true);
  assert.equal(
    model.sampleGroups[0]?.description,
    "Gian hàng dữ liệu mẫu phục vụ trải nghiệm enab.",
  );

  const empty = buildOwnedDirectoryModel({ claims: [], shops: [], sampleGroups: [] }, products, NOW);
  assert.equal(empty.isEmpty, true);
  assert.equal(empty.hasSampleData, false);
});

test("benefit directory lists only sellable products from eligible benefit shops and handles sample and empty states", () => {
  const source: InclusiveVerificationSource = {
    claims: [
      makeClaim({ id: "00000000-0000-4000-8000-000000000010", shopId: "shop-benefit", kind: "benefit" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000011", shopId: "shop-owned", kind: "owned" }),
      makeClaim({ id: "00000000-0000-4000-8000-000000000012", shopId: "shop-benefit-expired", kind: "benefit", validUntil: EXPIRED }),
    ],
    shops: [
      { id: "shop-benefit", name: "Doanh nghiệp Xanh", description: "Hỗ trợ sinh kế" },
      { id: "shop-owned", name: "Gian hàng NKT làm chủ", description: "Không phải benefit" },
      { id: "shop-benefit-expired", name: "DN hết hạn", description: "Hết hạn" },
    ],
    sampleGroups: [
      {
        kind: "benefit",
        shopId: "sample-shop",
        shopName: "Gian hàng mẫu enab.",
        productIds: ["sb-1", "sb-2"],
      },
    ],
  };

  const products: Product[] = [
    makeProduct({ id: "b-1", shopId: "shop-benefit", shop: "Doanh nghiệp Xanh", name: "Sổ tay thủ công", price: 75000 }),
    makeProduct({ id: "b-draft", shopId: "shop-benefit", shop: "Doanh nghiệp Xanh", publicationStatus: "draft" }),
    makeProduct({ id: "o-1", shopId: "shop-owned", shop: "Gian hàng NKT làm chủ" }),
    makeProduct({ id: "e-1", shopId: "shop-benefit-expired", shop: "DN hết hạn" }),
    makeProduct({ id: "sb-1", shopId: "sample-shop", shop: "Gian hàng mẫu enab.", name: "Dây buộc tóc", price: 37000 }),
    makeProduct({ id: "sb-2", shopId: "sample-shop", shop: "Gian hàng mẫu enab.", name: "Kẹp tóc nơ", price: 42000 }),
  ];

  const model = buildBenefitDirectoryModel(source, products, NOW);
  assert.equal(model.verifiedProductCount, 1);
  assert.deepEqual(
    model.verifiedProducts.map((e) => ({ id: e.product.id, shopId: e.shopId, isSample: e.isSample })),
    [{ id: "b-1", shopId: "shop-benefit", isSample: false }],
  );
  assert.equal(model.sampleProductCount, 2);
  assert.equal(model.hasSampleData, true);
  assert.equal(model.isEmpty, false);

  const verifiedNoProducts = buildBenefitDirectoryModel(
    {
      claims: [makeClaim({ id: "00000000-0000-4000-8000-000000000020", shopId: "shop-benefit", kind: "benefit" })],
      shops: [{ id: "shop-benefit", name: "Doanh nghiệp Xanh", description: null }],
      sampleGroups: [],
    },
    [],
    NOW,
  );
  assert.equal(verifiedNoProducts.isEmpty, true);
  assert.equal(verifiedNoProducts.hasSampleData, false);
});

test("owned directory deduplicates shops present in both verified claims and sampleGroups and paginates shops & products independently at 12 per page", () => {
  const shops = Array.from({ length: 15 }, (_, i) => ({
    id: `shop-${i + 1}`,
    name: `Gian hàng ${i + 1}`,
    description: "Mô tả",
  }));
  const claims = shops.map((s, i) =>
    makeClaim({
      id: `00000000-0000-4000-8000-${String(i + 1).padStart(12, "0")}`,
      shopId: s.id,
      kind: "owned",
    }),
  );
  const products = Array.from({ length: 26 }, (_, i) =>
    makeProduct({
      id: `prod-${i + 1}`,
      shopId: `shop-${(i % 15) + 1}`,
      shop: `Gian hàng ${(i % 15) + 1}`,
      name: `Sản phẩm ${i + 1}`,
    }),
  );

  const model = buildOwnedDirectoryModel(
    {
      claims,
      shops,
      sampleGroups: [
        {
          kind: "owned",
          shopId: "shop-1",
          shopName: "Gian hàng 1",
          productIds: ["prod-1"],
        },
      ],
    },
    products,
    NOW,
  );

  assert.equal(INCLUSIVE_PAGE_SIZE, 12);
  assert.equal(model.verifiedShopCount, 15);
  assert.equal(model.verifiedProductCount, 26);
  assert.equal(model.sampleShopCount, 0, "Shop already verified should not be duplicated as sample");

  const params = new URLSearchParams("shopPage=2&productPage=3");
  const shopSlice = paginateSection(model.verifiedGroups, params, "shopPage");
  const productSlice = paginateSection(model.verifiedProducts, params, "productPage");

  assert.equal(shopSlice.page, 2);
  assert.equal(shopSlice.pages, 2);
  assert.equal(shopSlice.items.length, 3);
  assert.equal(shopSlice.start, 13);
  assert.equal(shopSlice.end, 15);

  assert.equal(productSlice.page, 3);
  assert.equal(productSlice.pages, 3);
  assert.equal(productSlice.items.length, 2);
  assert.equal(productSlice.start, 25);
  assert.equal(productSlice.end, 26);

  // Changing shopPage keeps productPage intact and vice versa
  assert.equal(
    sectionPageHref("/inclusive/owned", params, "shopPage", 1),
    "/inclusive/owned?productPage=3",
  );
  assert.equal(
    sectionPageHref("/inclusive/owned", params, "productPage", 2),
    "/inclusive/owned?shopPage=2&productPage=2",
  );
});
