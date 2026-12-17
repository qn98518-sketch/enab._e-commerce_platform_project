import "./require-disposable.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  for (const [route, key] of [
    ["/shared", "enab.shared-cart"],
    ["/cart", "enab.cart.buyer"],
  ]) {
    const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
    p.setDefaultTimeout(10000);
    await p.addInitScript((key) => {
      sessionStorage.setItem("enab.demo-session", "buyer");
      const cart = { 1: 1, "missing-product": 1 };
      localStorage.setItem(
        key,
        JSON.stringify(
          key === "enab.shared-cart"
            ? {
                cart,
                email: "demo@example.invalid",
                status: "review",
                invitedAt: Date.now(),
              }
            : cart,
        ),
      );
    }, key);
    await p.goto((process.env.APP_URL || "http://127.0.0.1:3000") + route, {
      waitUntil: "networkidle",
    });
    const confirm = p.getByRole("button", {
      name: route === "/shared" ? "Duyệt và thanh toán" : "Tiếp tục thanh toán",
      exact: true,
    });
    assert.ok(await confirm.isDisabled());
    await p.getByRole("button", { name: "Xóa sản phẩm không còn bán" }).click();
    assert.ok(await confirm.isEnabled());
    assert.ok(
      !(await p.evaluate((k) => localStorage.getItem(k), key)).includes(
        "missing-product",
      ),
    );
    console.log(
      "PASS",
      route,
      "remove unavailable item, preserve available item, enable checkout",
    );
  }
} finally {
  await browser.close();
}
