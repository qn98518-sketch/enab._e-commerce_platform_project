import { initial, remote, type Product } from "./model";
import { readLocal } from "@/lib/storage/demoStore";
import { hasActiveCategory } from "./categories";
import { validClaim, type ClaimKind } from "@enab/shared/verification";
export function hasValidClaim(p: Product, kind: ClaimKind) {
  return (p.verificationClaims ?? []).some(
    (c) =>
      c.shopId === p.shopId &&
      c.kind === kind &&
      (kind === "made" ? c.skuId === (p.skuId ?? p.id) : c.skuId === null) &&
      validClaim(c),
  );
}

// These are public sample profiles only. Remote catalogs supply their own fields.
const profiles: Record<string, [string, string]> = {
  "nha-may": [
    "Nhà Mây chọn túi đan, trang phục và quà tặng dùng hằng ngày.",
    "Gửi hàng trong 2 ngày làm việc. Nhắn tin cho shop trong 7 ngày nếu cần đổi kích cỡ, sản phẩm còn nguyên tem.",
  ],
  "moc-studio": [
    "Mộc Studio tuyển chọn đồ dùng bàn ăn và thiết bị cho góc làm việc.",
    "Đồ gốm được bọc riêng khi giao. Nếu hàng vỡ hoặc giao sai mẫu, hãy gửi ảnh qua tin nhắn để được hỗ trợ đổi hàng.",
  ],
  "goc-song": [
    "Góc Sống mang đến đồ bếp và hộp quà cho gia đình.",
    "Gửi hàng trong 1–3 ngày làm việc. Liên hệ shop nếu thiếu món hoặc bao bì bị hỏng.",
  ],
  "ket-noi-store": [
    "Kết Nối Store chuyên sản phẩm chăm sóc cá nhân.",
    "Shop đóng gói kín khi giao và hỗ trợ đổi sản phẩm giao sai, còn nguyên niêm phong.",
  ],
  "binh-minh-store": [
    "Bình Minh Store chọn đèn, vải và đồ trang trí nhà.",
    "Shop xác nhận thời gian giao qua tin nhắn và hỗ trợ đổi hàng lỗi khi nhận.",
  ],
};
const sampleIds = new Map(initial.map((p) => [p.shop, p.shopId!]));
const audioProfile = [
  "Tai nghe và phụ kiện âm thanh cho công việc và giải trí.",
  "Gửi hàng trong 2 ngày làm việc. Liên hệ shop để đổi thiết bị nếu phát sinh lỗi kỹ thuật khi nhận.",
];

export function publicCatalog(items: Product[], saved = true): Product[] {
  const groups = new Map<string, Product[]>();
  for (const p of items) {
    // Name lookup is only for pre-ID fixtures in older demo sessions.
    const id =
      p.shopId || (!remote && sampleIds.get(p.shop)) || "legacy-" + p.id;
    const group = groups.get(id) ?? [];
    group.push(p);
    groups.set(id, group);
  }
  const shops = new Map<string, Partial<Product>>();
  for (const [shopId, group] of groups) {
    const first = group[0];
    const fields =
      !remote && saved
        ? readLocal<{ fields?: Record<string, string> }>(
            "enab:seller:shop:" + shopId,
            {},
          ).fields
        : undefined;
    const defaults = !remote
      ? (profiles[shopId] ??
        (sampleIds.get(first.shop) === shopId ? audioProfile : []))
      : [];
    const suspended = group.some((p) => p.shopStatus === "suspended");
    const verified =
      !suspended && group.some((p) => hasValidClaim(p, "verified"));
    shops.set(shopId, {
      shopId,
      shop: fields?.name || first.shop,
      verified,
      shopBio: fields?.description || first.shopBio || defaults[0],
      shopPolicy: fields?.policy || first.shopPolicy || defaults[1],
      shopStatus: suspended ? "suspended" : "active",
      ...(suspended && { stock: 0 }),
    });
  }
  return items
    .filter(
      (p) =>
        !p.discontinued &&
        (!p.publishedAt || Date.parse(p.publishedAt) <= Date.now()) &&
        (!p.publicationStatus || p.publicationStatus === "published") &&
        hasActiveCategory(p),
    )
    .map((p) => ({
      ...p,
      made: hasValidClaim(p, "made"),
      ...shops.get(
        p.shopId || (!remote && sampleIds.get(p.shop)) || "legacy-" + p.id,
      ),
    }));
}

export function resolveShop(products: Product[], value: string) {
  if (products.some((p) => p.shopId === value)) return value;
  const ids = new Set(
    products.filter((p) => p.shop === value).map((p) => p.shopId),
  );
  return ids.size === 1 ? [...ids][0] : undefined;
}
export const storeUrl = (shopId: string) =>
  "/store?" + new URLSearchParams({ shopId });
