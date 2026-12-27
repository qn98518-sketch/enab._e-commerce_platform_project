import test from "node:test";
import assert from "node:assert/strict";
import { type PublicVoucher } from "@enab/shared/offers";
import { accountReturnTo } from "@/lib/auth/account-return";
import { shoppingSignInUrl } from "@/lib/auth/shopping-return";
import { offerForOne } from "./offer-pricing";

const rose = { id: "rose-1", price: 56000, stock: 8 };
const promo: PublicVoucher = {
  title: "Test",
  code: "ENAB10",
  minSpend: 0,
  percentOff: 10,
  maxDiscount: 30000,
  startsAt: "2026-01-01T00:00:00Z",
  endsAt: "2027-01-01T00:00:00Z",
  productIds: [rose.id],
  scope: "platform",
  shopName: null,
  perUserLimit: 1,
};

test("one item uses checkout rounding, max discount and zero-price support", () => {
  assert.equal(offerForOne(rose, [promo]).best?.price, 50400);
  assert.equal(
    offerForOne({ ...rose, price: 56005 }, [promo]).best?.discount,
    5601,
  );
  assert.equal(
    offerForOne({ ...rose, price: 500000 }, [promo]).best?.price,
    470000,
  );
  assert.equal(
    offerForOne(rose, [{ ...promo, percentOff: 100, maxDiscount: 56000 }]).best
      ?.price,
    0,
  );
});
test("chooses the greatest actual discount and honors a selected code", () => {
  const capped = {
    ...promo,
    code: "SAVE50",
    percentOff: 50,
    maxDiscount: 5000,
  };
  assert.equal(offerForOne(rose, [capped, promo]).best?.code, promo.code);
  assert.equal(offerForOne(rose, [capped]).best?.code, capped.code);
  assert.equal(
    offerForOne(rose, [{ ...promo, minSpend: rose.price }]).best?.code,
    promo.code,
  );
});
test("no misleading discounts for unavailable or ineligible products", () => {
  assert.equal(
    offerForOne(rose, [{ ...promo, minSpend: 56001 }]).best,
    undefined,
  );
  assert.equal(
    offerForOne(rose, [{ ...promo, productIds: ["other"] }]).best,
    undefined,
  );
  assert.equal(offerForOne({ ...rose, stock: 0 }, [promo]).best, undefined);
  assert.equal(offerForOne(rose, [{ ...promo, code: "A&B" }]).best, undefined);
});
test("buy-now retains product, quantity and voucher across sign-in", () => {
  const offer = offerForOne(rose, [promo]).best!;
  assert.equal(offer.href, "/checkout?buy=rose-1&quantity=1&code=ENAB10");
  const login = new URL(
    shoppingSignInUrl(offer.href),
    "https://example.invalid",
  );
  assert.equal(accountReturnTo(login.searchParams.get("next")), offer.href);
});
