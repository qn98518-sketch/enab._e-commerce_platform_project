import { chromium } from "playwright";
const b = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
const p = await b.newPage({ viewport: { width: 390, height: 850 } });
for (const path of [
  "/seller",
  "/",
  "/products",
  "/product/1",
  "/admin",
  "/messages",
  "/cart",
  "/shared",
  "/academy",
  "/business",
]) {
  await p.goto((process.env.APP_URL || "http://localhost:3000") + path);
  await p.waitForSelector('html[style*="font-size"]', { state: "attached" });
  await p.evaluate(() => document.fonts.ready);
  for (const font of [100, 200]) {
    await p.evaluate(
      (n) => (document.documentElement.style.fontSize = n + "%"),
      font,
    );
    for (const width of [390, 320, 768, 1024, 1440]) {
      await p.setViewportSize({ width, height: 850 });
      const stats = await p.evaluate(() => [
        document.documentElement.scrollWidth - innerWidth,
        [...document.querySelectorAll("body *")]
          .filter(
            (e) =>
              e.getBoundingClientRect().right > innerWidth + 2 &&
              !e.closest(".seller-table-wrap,.pt-table-wrap"),
          )
          .slice(0, 5)
          .map((x) => x.tagName + "." + x.className),
      ]);
      if (stats[0] > 0) {
        console.log(path, font, width, JSON.stringify(stats));
        process.exitCode = 1;
      }
    }
  }
}
await b.close();
