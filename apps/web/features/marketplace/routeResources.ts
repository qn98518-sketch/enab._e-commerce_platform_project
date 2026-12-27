// Keep the catalog away from routes with independent, often private, data.
const catalogPages = new Set([
  "/",
  "/products",
  "/stores",
  "/store",
  "/saved",
  "/categories",
  "/category",
  "/inclusive",
  "/inclusive/owned",
  "/inclusive/benefiting",
  "/business",
  "/collections/detail",
  "/stories/detail",
  "/history",
  "/shared",
]);
export function needsCatalog(path: string, params: URLSearchParams) {
  if (path.startsWith("/product/") || catalogPages.has(path)) return true;
  if (path === "/messages")
    return (
      params.has("product") || (params.has("shop") && !params.has("shopId"))
    );
  if (path === "/account")
    return params.get("view") === "viewed";
  if (path === "/checkout" || path === "/cart")
    return params.has("buy") || params.has("shared");
  return false;
}

// Only fetch code. API calls still belong to mounted screens and their session.
const loaders = new Map<string, () => Promise<unknown>>([
  ["/business", () => import("@/features/business/Business")],
  ["/academy", () => import("@/features/academy/Academy")],
  ["/community", () => import("@/features/community/Community")],
  ["/messages", () => import("@/features/portals/Inbox")],
  ["/account", () => import("@/features/account/BuyerAccount")],
  ["/seller", () => import("@/features/seller/SellerEntry")],
  ["/admin", () => import("@/features/admin/AdminPortal")],
  ["/checkout", () => import("@/features/checkout/CloudCheckout")],
  ["/cart", () => import("@/features/checkout/CloudCheckout")],
  ["/orders", () => import("@/features/account/BuyerPurchases")],
]);
const started = new Set<() => Promise<unknown>>();
export function warmRoute(path: string, speculative = false) {
  if (speculative) {
    const connection = (
      navigator as Navigator & {
        connection?: { saveData?: boolean; effectiveType?: string };
      }
    ).connection;
    if (connection?.saveData || connection?.effectiveType?.includes("2g"))
      return;
  }
  const load = loaders.get(path);
  if (!load || started.has(load)) return;
  started.add(load);
  void load().catch(() => started.delete(load));
}
