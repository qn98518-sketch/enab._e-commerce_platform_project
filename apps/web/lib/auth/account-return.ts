import { adminSection } from "../../features/admin/navigation";
import { shoppingReturnTo } from "./shopping-return";
const uuid =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Navigation only. Every destination still verifies its own live business permissions.
export function accountReturnTo(value: string | null): string | null {
  const shopping = shoppingReturnTo(value);
  if (shopping) return shopping;
  if (
    !value ||
    !value.startsWith("/") ||
    value.startsWith("//") ||
    /[\\\r\n\t]/.test(value)
  )
    return null;
  try {
    const u = new URL(value, "https://enab.invalid"),
      q = u.searchParams,
      keys = [...q.keys()];
    if (
      u.origin !== "https://enab.invalid" ||
      u.hash ||
      new Set(keys).size !== keys.length
    )
      return null;
    let allowed: string[] = [];
    if (u.pathname === "/seller") {
      const section = q.get("section");
      if (
        section !== null &&
        ![
          "overview",
          "onboarding",
          "helper",
          "finance",
          "orders",
          "products",
          "shop",
          "claims",
          "service",
        ].includes(section)
      )
        return null;
      allowed = ["section", "shopId"];
      if (q.has("shopId") && !uuid.test(q.get("shopId")!)) return null;
      if (section === "orders") {
        allowed.push("order");
        if (q.has("order") && !uuid.test(q.get("order")!)) return null;
      }
      if (section === "onboarding") {
        allowed.push("application", "step");
        if (q.has("application") && !uuid.test(q.get("application")!))
          return null;
        if (q.has("step") && !/^[1-4]$/.test(q.get("step")!)) return null;
      }
      if (section === "helper") {
        allowed.push("incoming", "invite");
        if (q.has("incoming") && q.get("incoming") !== "1") return null;
        if (
          q.has("invite") &&
          (!uuid.test(q.get("invite")!) || q.get("incoming") !== "1")
        )
          return null;
      }
    } else if (u.pathname === "/community") {
      allowed = ["view", "id", "post", "group", "tab", "author"];
      for (const key of ["id", "group", "post", "author"])
        if (q.has(key) && !uuid.test(q.get(key)!)) return null;
      for (const key of ["view", "tab"])
        if (q.has(key) && !/^[a-z-]{1,32}$/.test(q.get(key)!)) return null;
    } else if (u.pathname === "/admin") {
      const section = adminSection(q.get("section"));
      if (!section) return null;
      allowed = ["section", "ref"];
      if (["seller-app", "product-review"].includes(section))
        allowed.push("shopId");
      if (section === "variants") allowed.push("productId");
      for (const k of ["ref", "shopId", "productId"])
        if (q.has(k) && !uuid.test(q.get(k)!)) return null;
    } else if (u.pathname === "/support") {
      allowed = ["ticket", "draft", "order", "step", "queue"];
      for (const k of ["ticket", "draft", "order"])
        if (q.has(k) && !uuid.test(q.get(k)!)) return null;
      if (q.has("queue") && q.get("queue") !== "1") return null;
      if ((q.get("step") ?? "").length > 80) return null;
    } else if (u.pathname === "/review") {
      allowed = ["shopId"];
      if (q.has("shopId") && !uuid.test(q.get("shopId")!)) return null;
    } else if (
      !["/history", "/wallet", "/help/admin", "/policies/admin"].includes(
        u.pathname,
      )
    )
      return null;
    if (keys.some((k) => !allowed.includes(k))) return null;
    return u.pathname + u.search;
  } catch {
    return null;
  }
}
