import { adminScreens, type AdminScreen } from "@enab/shared/admin";

const aliases = new Map([
  ["login", "dashboard"],
  ["verify", "claims"],
  ["finance", "reconcile"],
  ["fulfilment", "fulfillment"],
]);
const sections = new Set([
  "dashboard",
  "guide",
  ...adminScreens.map((s) => s.id),
]);
export function adminSection(value: string | null) {
  const id = value === null ? "dashboard" : (aliases.get(value) ?? value);
  return sections.has(id) ? id : null;
}

export function adminHref(section: string, ref?: string) {
  const params = new URLSearchParams();
  if (section !== "dashboard") params.set("section", section);
  if (ref) params.set("ref", ref);
  return "/admin" + (params.size ? "?" + params : "");
}

// Cuog 59ad6da, Records. Resolve destinations against the current actor's access.
export function relatedScreens(screen: AdminScreen, visible: AdminScreen[]) {
  return visible.filter(
    (other) =>
      other.adapter !== "planned" && screen.related?.includes(other.id),
  );
}

const orderScreens = [
  "orders",
  "order-items",
  "order-timeline",
  "shipments",
  "returns",
  "disputes",
  "payments",
  "refunds",
  "order-exceptions",
  "payment-exceptions",
];
const skuScreens = ["variants", "inventory", "b2c-offers", "stock-history"];
const assessmentScreens = ["b2b-app", "b2b-assessments", "capability-review"];
export function recordLinks(
  screen: string,
  row: Record<string, unknown>,
  visible: AdminScreen[],
) {
  const [targets, ref] = orderScreens.includes(screen)
    ? ([
        orderScreens,
        screen === "orders" || screen === "order-exceptions"
          ? row.id
          : row.order_id,
      ] as const)
    : skuScreens.includes(screen)
      ? ([
          skuScreens,
          screen === "stock-history" ? row.sku_id : row.id,
        ] as const)
      : assessmentScreens.includes(screen)
        ? ([assessmentScreens, row.id] as const)
        : screen === "buyers"
          ? ([["buyer-history"], row.id] as const)
          : screen === "buyer-history"
            ? ([["orders"], row.id] as const)
            : screen === "stores"
              ? ([["seller-app", "product-review"], row.id] as const)
              : screen === "products"
                ? ([["variants"], row.id] as const)
                : screen === "learners"
                  ? ([["certificate-eligibility"], row.id] as const)
                  : screen === "certificate-eligibility"
                    ? ([["learners"], row.id] as const)
                    : ([[], null] as const);
  if (typeof ref !== "string") return [];
  return visible
    .filter(
      (s) => s.id !== screen && (targets as readonly string[]).includes(s.id),
    )
    .map((s) => ({
      title: s.title,
      href:
        screen === "stores"
          ? adminHref(s.id) + "&shopId=" + encodeURIComponent(ref)
          : screen === "products"
            ? adminHref(s.id) + "&productId=" + encodeURIComponent(ref)
            : adminHref(s.id, ref),
    }));
}
