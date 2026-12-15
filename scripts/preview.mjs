import { chromium } from "playwright";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 1050 } });
page.on("pageerror", (e) => console.error(e.message.slice(0, 250)));
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 180));
});
const url = process.env.APP_URL || "http://localhost:3000";
await page.goto(url);
await page.waitForTimeout(750);
await page.evaluate(() => document.fonts.ready);
console.log((await page.locator("body").innerText()).slice(0, 250));
for (const width of [1440, 390]) {
  await page.setViewportSize({ width, height: width === 390 ? 900 : 1050 });
  await page.screenshot({
    path: "screenshots/home-" + width + ".png",
    animations: "disabled",
  });
}
await browser.close();
