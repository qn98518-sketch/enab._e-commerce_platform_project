import { remote, type Product } from "@/features/catalog/model";

import {
  businessNeedOptions,
  businessNeedsSchema,
  type BusinessNeed,
} from "@enab/shared/workspace";
import { belongsToCategory } from "@/features/catalog/categories";
import { hasValidClaim } from "@/features/catalog/shops";
import { normalize } from "@/features/catalog/model";
const photos = [
  "gifts.webp",
  "paper.webp",
  "event.webp",
  "equipment.jpg",
  "wholesale.webp",
];
export const needs = businessNeedOptions.map((need, index) => ({
  ...need,
  photo: photos[index],
}));
const samples = [
  [
    "gifts",
    "Bộ quà tặng doanh nghiệp",
    "Góc Sống",
    "Quà tặng",
    "Hộp giấy kraft gồm cốc, sổ và phụ kiện. Có thể yêu cầu thiệp riêng theo từng người nhận.",
    "gift event",
  ],
  [
    "paper",
    "Sổ tay bìa vải",
    "Mộc Studio",
    "Văn phòng phẩm",
    "Sổ ghi chép dùng trong hội thảo hoặc bộ quà nhân viên. Ghi rõ khổ giấy, số trang và yêu cầu in bìa.",
    "office event gift",
  ],
  [
    "bags",
    "Túi vải canvas",
    "Nhà Mây",
    "Thời trang",
    "Túi hai quai bằng vải mộc. Gửi kích thước túi, màu vải và vị trí in để nhà cung cấp kiểm tra mẫu.",
    "event gift wholesale",
  ],
  [
    "basket",
    "Giỏ đan thủ công",
    "Nhà Mây",
    "Thủ công",
    "Giỏ đan có quai dùng để đóng quà hoặc trưng bày. Kích thước và màu sợi có thể thay đổi theo lô.",
    "gift wholesale",
  ],
  [
    "supplies",
    "Khay đựng văn phòng phẩm",
    "Mộc Studio",
    "Văn phòng phẩm",
    "Khay chia ngăn để bút, sổ và giấy ghi chú. Trao đổi kích thước, số ngăn và chất liệu trước khi đặt.",
    "office equipment",
  ],
];
// The reference products are available only in the local procurement demo.
const examples: Product[] = samples.map(
  ([photo, name, shop, category, description, tags]) => ({
    businessNeeds: businessNeedsSchema.parse(tags.split(" ")),
    id: "biz-" + photo,
    image: "/business/" + photo + ".webp",
    name,
    shop,
    category,
    description,
    price: 0,
    stock: 0,
    sold: 0,
    rating: 0,
    made: false,
  }),
);
export function matchesNeed(product: Product, key: string) {
  return !key || (product.businessNeeds ?? []).includes(key as BusinessNeed);
}
export function filterBusinessProducts(
  products: Product[],
  filters: {
    need: string;
    category: string;
    verified: boolean;
    query: string;
  },
  translate: (s: string) => string = (s) => s,
) {
  const verifiedShops = new Set(
    products
      .filter((p) => p.shopId && hasValidClaim(p, "verified"))
      .map((p) => p.shopId),
  );
  const query = normalize(filters.query.trim());
  return products.filter(
    (p) =>
      matchesNeed(p, filters.need) &&
      (!filters.category || belongsToCategory(p, filters.category)) &&
      (!filters.verified || Boolean(p.shopId && verifiedShops.has(p.shopId))) &&
      normalize([p.name, p.shop, p.category].flatMap(s=>[s,translate(s)]).join(" ")).includes(query),
  );
}
export const businessPageSize = 12;
export function businessPage<T>(items: T[], requestedPage: number) {
  const pages = Math.max(1, Math.ceil(items.length / businessPageSize));
  const page = Number.isSafeInteger(requestedPage)
    ? Math.min(pages, Math.max(1, requestedPage))
    : 1;
  const offset = (page - 1) * businessPageSize;
  return {
    items: items.slice(offset, offset + businessPageSize),
    page,
    pages,
    from: items.length ? offset + 1 : 0,
    to: Math.min(items.length, offset + businessPageSize),
  };
}

export function businessProducts(products: Product[]) {
  return remote ? products : [...examples, ...products];
}
