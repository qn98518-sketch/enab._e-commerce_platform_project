import test from "node:test";
import assert from "node:assert/strict";
import { pageHref, productPage } from "./productPages";

test("page 58 products into 15/15/15/13 with no gaps or duplicates", () => {
  const products = Array.from({ length: 58 }, (_, i) => i + 1);
  const pages = [1, 2, 3, 4].map((n) =>
    productPage(products, new URLSearchParams("page=" + n)),
  );
  assert.deepEqual(
    pages.map((p) => p.items.length),
    [15, 15, 15, 13],
  );
  assert.deepEqual(
    pages.flatMap((p) => p.items),
    products,
  );
  assert.equal(pages[3].count, "46–58 / 58");
});
test("handle empty, exact, invalid and out-of-range pages after filtering", () => {
  const params = new URLSearchParams("page=5");
  assert.equal(productPage([], params).pages, 0);
  assert.equal(productPage(Array(15), params).page, 1);
  assert.equal(productPage(Array(16), params).page, 2);
  for (const raw of ["-1", "0", "2.5", "2x", ""]) {
    assert.equal(
      productPage(Array(45), new URLSearchParams("page=" + raw)).page,
      1,
    );
  }
});
test("pager preserves the selected voucher and does not change the current URL parameters", () => {
  const params = new URLSearchParams("code=ABC%2B1&page=2");
  assert.equal(pageHref("/offers", params, 3), "/offers?code=ABC%2B1&page=3");
  assert.equal(pageHref("/offers", params, 1), "/offers?code=ABC%2B1");
  assert.equal(
    pageHref("/inclusive", new URLSearchParams("page=4"), 1),
    "/inclusive",
  );
  assert.equal(params.get("page"), "2");
});
