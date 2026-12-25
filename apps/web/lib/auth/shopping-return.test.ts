import assert from "node:assert/strict";
import { test } from "node:test";
import { shoppingReturnTo, shoppingSignInUrl } from "./shopping-return";

test("shopping continuation preserves product, quantity and cart routes", () => {
  for (const route of [
    "/cart",
    "/shared",
    "/checkout?buy=sku-123&quantity=2",
    "/product/divyangkart-potli-85145f",
  ])
    assert.equal(shoppingReturnTo(route), route);
  const url = new URL(
    shoppingSignInUrl("/checkout?buy=sku-123&quantity=2"),
    "https://enab.invalid",
  );
  assert.equal(url.searchParams.get("reason"), "shopping");
  assert.equal(
    url.searchParams.get("next"),
    "/checkout?buy=sku-123&quantity=2",
  );
});
test("shopping continuation rejects external and unrelated destinations", () => {
  for (const route of [
    null,
    "https://evil.test/cart",
    "//evil.test/cart",
    "/\\evil.test/cart",
    "javascript:alert(1)",
    "/admin",
    "/account?next=//evil.test",
    "/cart#fragment",
    "/product/../admin",
    "/%2f%2fevil.test",
  ])
    assert.equal(shoppingReturnTo(route), null, String(route));
});
