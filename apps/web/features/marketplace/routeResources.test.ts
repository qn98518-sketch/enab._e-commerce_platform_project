import assert from "node:assert/strict";
import test from "node:test";
import { needsCatalog } from "./routeResources";

function usesProducts(path: string) {
  const url = new URL(path, "https://example.invalid");
  return needsCatalog(url.pathname, url.searchParams);
}

test("the marketplace catalog does not block independent screens", () => {
  for (const path of [
    "/admin?section=orders",
    "/seller",
    "/academy",
    "/community",
    "/cart",
    "/checkout",
    "/orders",
    "/help",
    "/account?view=signin",
    "/support",
    "/messages?shopId=known&shop=label",
    "/stories",
    "/offers",
  ])
    assert.equal(usesProducts(path), false, path);
});

test("item lookup, history and shared shopping still get the catalog", () => {
  for (const path of [
    "/",
    "/product/1",
    "/products",
    "/business",
    "/shared",
    "/account?view=viewed",
    "/history",
    "/checkout?buy=1",
    "/checkout?shared=1",
    "/messages?shop=label",
    "/messages?product=1",
    "/collections/detail?id=x",
    "/stories/detail?id=x",
    "/inclusive/owned",
  ])
    assert.equal(usesProducts(path), true, path);
});
