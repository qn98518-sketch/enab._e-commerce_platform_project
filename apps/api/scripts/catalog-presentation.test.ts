import "reflect-metadata";
import { test } from "node:test";
import assert from "node:assert/strict";
import { catalogMedia, catalogProduct } from "../src/catalog-presentation";
const base = () => ({
  id: "00000000-0000-4000-8000-000000000001",
  product_id: "00000000-0000-4000-8000-000000000002",
  shop_id: "00000000-0000-4000-8000-000000000003",
  title: "Sản phẩm",
  description: "Mô tả",
  price: "259000",
  available: 2,
  sold: "0",
  rating: 0,
  review_count: 0,
  object_key: "/products/main.webp",
  shop_name: "Gian hàng",
  category_name: "Thủ công",
  claims: [],
});
test("public DTO exposes approved gallery/specifications but no draft, legal evidence or private contact fields", () => {
  const p = catalogProduct({
    ...base(),
    sku_code: "SKU-001",
    approved_attributes: {
      material: "Mây",
      weight: 200,
      colors: ["Xanh", "Vàng"],
      nested: { secret: "PRIVATE" },
      import_key: "PRIVATE",
      exchange_rate: 305,
      source_price: 100,
      source_currency: "INR",
    },
    approved_images: [
      { key: "/products/main.webp", alt: "Trùng" },
      { key: "/products/detail.webp", alt: "Chi tiết" },
      { key: "javascript:alert(1)", alt: "Sai" },
    ],
    draft_data: { contact: "PRIVATE" },
    evidence_ref: "PRIVATE",
    pending_profile: { contact: "PRIVATE" },
    phone: "PRIVATE",
    approved_origin: "Việt Nam",
    is_sample: true,
  });
  assert.equal(p.code, "SKU-001");
  assert.equal(p.images.length, 2);
  assert.equal(p.images[1].alt, "Chi tiết");
  assert.deepEqual(p.specifications, {
    material: "Mây",
    weight: "200",
    colors: "Xanh, Vàng",
  });
  assert.equal(JSON.stringify(p).includes("PRIVATE"), false);
  assert.equal(p.isSample, true);
  assert.equal(p.reviewCount, 0);
});
test("media accepts published HTTPS/root assets and supported public image references, rejecting active/insecure schemes", () => {
  assert.equal(
    catalogMedia("image:00000000-0000-4000-8000-000000000001"),
    "/api/backend/workspace/media/00000000-0000-4000-8000-000000000001",
  );
  for (const input of [
    "javascript:alert(1)",
    "data:image/svg+xml,abc",
    "http://example.test/a",
    "file:///x",
  ])
    assert.equal(catalogMedia(input), "");
  assert.equal(
    catalogMedia("images/a b.webp", "https://cdn.example.test"),
    "https://cdn.example.test/images/a%20b.webp",
  );
});
test("catalog does not silently coerce unsupported commercial values and limits gallery size", () => {
  assert.throws(() => catalogProduct({ ...base(), price: "9007199254740992" }));
  assert.throws(() => catalogProduct({ ...base(), available: -1 }));
  const p = catalogProduct({
    ...base(),
    approved_images: Array.from({ length: 20 }, (_, i) => ({
      key: `/images/${i}.webp`,
      alt: String(i),
    })),
  });
  assert.equal(p.images.length, 12);
});

test("category-approved custom specs are supported, import accounting metadata is not shown as product specs", () => {
  const p = catalogProduct({
    ...base(),
    is_sample: true,
    approved_attributes: {
      custom: "Giá trị công khai",
      source_price: 111,
      exchange_rate: 22,
      import_key: "INTERNAL",
      source_url: "https://example.test/product",
      source_shop: "Nguồn tham khảo",
    },
    attribute_definitions: [
      { key: "custom", label: "Thông số riêng" },
      { key: "import_key", label: "Mã nhập" },
    ],
  });
  assert.deepEqual(p.specifications, { "Thông số riêng": "Giá trị công khai" });
  assert.equal(p.referenceSource?.url, "https://example.test/product");
  assert.equal(JSON.stringify(p).includes("INTERNAL"), false);
  const unsafe = catalogProduct({
    ...base(),
    is_sample: true,
    approved_attributes: { source_url: "javascript:alert(1)" },
  });
  assert.equal(unsafe.referenceSource, undefined);
});
