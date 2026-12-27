import { MAX_CHECKOUT_TOTAL, percentDiscount } from "@enab/shared/checkout";
import type { PublicOfferProduct, PublicVoucher } from "@enab/shared/offers";

// Compare one unit, before delivery. Account limits and the remaining
// campaign budget are checked by the server when it quotes the order.
export function offerForOne(
  product: Pick<PublicOfferProduct, "id" | "price" | "stock">,
  vouchers: readonly Pick<
    PublicVoucher,
    "code" | "productIds" | "minSpend" | "percentOff" | "maxDiscount"
  >[],
) {
  let best:
    { code: string; discount: number; price: number; href: string } | undefined;
  let minimum: number | undefined;
  if (product.stock < 1 || product.price > MAX_CHECKOUT_TOTAL) return {};
  for (const v of vouchers) {
    if (
      !v.productIds.includes(product.id) ||
      !/^[a-zA-Z0-9_-]{1,40}$/.test(v.code) ||
      v.maxDiscount > MAX_CHECKOUT_TOTAL
    )
      continue;
    if (product.price < v.minSpend) {
      minimum = Math.min(minimum ?? v.minSpend, v.minSpend);
      continue;
    }
    const discount = percentDiscount(
      product.price,
      v.percentOff,
      v.maxDiscount,
    );
    if (discount <= (best?.discount ?? 0)) continue;
    best = {
      code: v.code,
      discount,
      price: product.price - discount,
      href:
        "/checkout?" +
        new URLSearchParams({
          buy: product.id,
          quantity: "1",
          code: v.code,
        }),
    };
  }
  return { best, minimum };
}
