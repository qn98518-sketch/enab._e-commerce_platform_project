import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
for (const url of [base, api])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const tickets = await (
  await fetch(api + "/tickets", { headers: { "x-demo-role": "buyer" } })
).json();
assert.ok(tickets.length, "Run the sample ticket tests first");
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
try {
  const context = await browser.newContext({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  const page = await context.newPage();
  await page.addInitScript(() =>
    sessionStorage.setItem("enab.demo-session", "buyer"),
  );
  const problems = [];
  for (const path of [
    "/messages",
    "/messages?tab=notifications",
    "/support?ticket=" + tickets[0].id,
    "/help",
    "/saved",
    "/store?shop=" + encodeURIComponent("Nhà Mây"),
  ]) {
    await page.goto(base + path, { waitUntil: "networkidle" });
    if (path.startsWith("/support"))
      await page.getByText("Lịch sử trạng thái").press("Enter");
    if (path === "/help") {
      const search = page.locator("#pt-help-query");
      await search.fill("zzzzz");
      const reset = page.getByRole("button", { name: "Xóa bộ lọc" });
      await reset.press("Enter");
      assert.equal(await search.inputValue(), "");
      await page.getByText("Cách yêu cầu hỗ trợ cho đơn hàng").press("Enter");
      await page.locator(".help-steps").waitFor();
    }
    const results = await new AxeBuilder({ page }).analyze();
    for (const v of results.violations.filter((v) =>
      ["serious", "critical"].includes(v.impact),
    ))
      problems.push([path, v.id, v.nodes.map((n) => n.target)]);
    console.log(
      path,
      results.violations.map((v) => v.id),
    );
  }
  assert.deepEqual(problems, []);
} finally {
  await browser.close();
}
