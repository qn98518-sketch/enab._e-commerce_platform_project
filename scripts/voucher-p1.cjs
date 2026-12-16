const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({
    executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
    args: ["--no-sandbox"],
  });
  try {
    const p = await b.newPage({ viewport: { width: 1440, height: 1000 } });
    const base = process.env.APP_URL || "http://127.0.0.1:3000";
    await p.goto(base + "/offers");
    await p.waitForSelector('html[style*="font-size"]', { state: "attached" });
    await p.getByText("Đã hết hạn", { exact: false }).waitFor();
    assert.equal(
      await p.getByRole("button", { name: /Lưu mã ENABOLD/ }).count(),
      0,
    );
    if (process.env.EVIDENCE)
      await p.screenshot({
        path: process.env.EVIDENCE + "/p1-voucher-terms.jpg",
        quality: 85,
      });
    await p.getByRole("button", { name: "Lưu mã ENAB10" }).click();
    await p
      .getByRole("link", { name: "Voucher của tôi", exact: true })
      .first()
      .click();
    await p.getByRole("heading", { name: "ENAB10" }).waitFor();
    await p.evaluate(() => localStorage.setItem("enab.cart", '{"1":1}'));
    await p.goto(base + "/cart");
    const field = p.getByRole("textbox", { name: "Nhập mã ưu đãi" });
    await field.fill("ENABOLD");
    await p.getByRole("button", { name: "Áp dụng", exact: true }).click();
    await p
      .getByText("Đã hết hạn vì thời gian áp dụng đã kết thúc.", {
        exact: true,
      })
      .waitFor();
    await field.fill("enab10");
    await p.getByRole("button", { name: "Áp dụng", exact: true }).click();
    await p.getByText("Đã áp dụng mã ENAB10.", { exact: true }).waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(base + "/offers");
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    if (process.env.EVIDENCE)
      await p.screenshot({
        path: process.env.EVIDENCE + "/p1-voucher-mobile.jpg",
        quality: 85,
        fullPage: true,
      });
    console.log(
      "Voucher terms, save, expiry, active checkout, and mobile layout passed",
    );
  } finally {
    await b.close();
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
