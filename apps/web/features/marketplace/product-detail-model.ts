import { quantitySchema } from "@enab/shared/checkout";
import type { Product } from "@/features/catalog/model";
import { validClaim, type PublicClaim } from "@enab/shared/verification";
export function detailClaims(p: Product, now = Date.now()): PublicClaim[] {
  return (p.verificationClaims ?? []).filter(
    (c) =>
      c.shopId === p.shopId &&
      validClaim(c, now) &&
      (c.kind === "made" ? c.skuId === (p.skuId ?? p.id) : c.skuId === null),
  );
}
export function detailImages(p: Product) {
  const all = [{ src: p.image, alt: p.alt || p.name }, ...(p.images ?? [])];
  return all
    .filter((i, n) => i.src && all.findIndex((x) => x.src === i.src) === n)
    .slice(0, 12);
}
export const detailQuantityLimit = (stock: number) =>
  Math.min(stock, quantitySchema.maxValue ?? stock);
export function quantityValue(value: string, stock: number) {
  const n = Number(value);
  return /^\d+$/.test(value) &&
    Number.isSafeInteger(n) &&
    quantitySchema.safeParse(n).success &&
    n <= stock
    ? n
    : null;
}
export function suggestedProducts(
  p: Product,
  products: Product[],
  now = Date.now(),
) {
  const seen = new Set<string>([p.family || p.id]);
  return products
    .filter(
      (x) =>
        x.id !== p.id &&
        !x.discontinued &&
        x.shopStatus !== "suspended" &&
        (!x.publicationStatus || x.publicationStatus === "published") &&
        (!x.publishedAt || Date.parse(x.publishedAt) <= now),
    )
    .sort(
      (a, b) =>
        Number(b.stock > 0) - Number(a.stock > 0) ||
        Number(b.category === p.category) - Number(a.category === p.category) ||
        Number(b.shopId === p.shopId) - Number(a.shopId === p.shopId),
    )
    .filter((x) => {
      const key = x.family || x.id;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}
export const specificationLabels: Record<string, string> = {
  material: "Chất liệu",
  colors: "Màu sắc",
  length: "Chiều dài",
  width: "Chiều rộng",
  height: "Chiều cao",
  capacity: "Dung tích / công suất",
  warranty: "Bảo hành",
  finish: "Hoàn thiện",
  model: "Dòng sản phẩm",
  dimensions: "Kích thước",
  size: "Kích thước",
  weight: "Khối lượng",
  color: "Màu sắc",
  brand: "Thương hiệu",
  origin: "Xuất xứ",
  pattern: "Kiểu dáng",
};
