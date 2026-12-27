import type { WorkspaceCapabilities } from "@enab/shared/workspace";

export type SellerShop = WorkspaceCapabilities["shops"][number];
export const sellerSections = [
  "overview",
  "shop",
  "products",
  "inventory",
  "shipping",
  "customers",
  "growth",
  "business",
  "support",
  "settings",
  "orders",
  "finance",
  "claims",
  "onboarding",
  "service",
  "helper",
] as const;
export type SellerSection = (typeof sellerSections)[number];
export function sellerSection(value?: string | null): SellerSection {
  return sellerSections.includes(value as SellerSection)
    ? (value as SellerSection)
    : "overview";
}
export function sellerShop(shops: SellerShop[], requested: string | null) {
  const shop =
    requested === null ? shops[0] : shops.find((s) => s.id === requested);
  return { shop, invalid: requested !== null && !shop };
}
export function sellerHref(
  shopId: string,
  section: SellerSection = "overview",
) {
  return "/seller?" + new URLSearchParams({ section, shopId }).toString();
}
export function sellerSubject(type?: SellerShop["subjectType"]) {
  return type === "individual"
    ? "Cá nhân"
    : type === "organization"
      ? "Tổ chức / doanh nghiệp"
      : type === "representative"
        ? "Đại diện hợp pháp"
        : "Gian hàng của bạn";
}
