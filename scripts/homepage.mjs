import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
const base = process.env.APP_URL || "http://127.0.0.1:3000";
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.setDefaultTimeout(6000);
  page.setDefaultNavigationTimeout(30000);
  await page.clock.install({ time: new Date("2026-01-02T12:00:00Z") });
  await page.clock.pauseAt(new Date("2026-01-02T12:00:10Z"));
  const hero = page.locator(".campaign");
  const current = async (i) =>
    assert.equal(
      await hero.locator(".pager button").nth(i).getAttribute("aria-pressed"),
      "true",
    );
  const tick = async (ms) => {
    await page.clock.fastForward(ms);
    await page.waitForTimeout(80);
  };
  const button = (name) => hero.getByRole("button", { name, exact: true });
  await page.goto(base);
  await button("Tạm dừng trình chiếu").waitFor();
  await tick(4999);
  await current(0);
  await tick(1);
  await current(1);
  await hero.hover();
  await tick(6000);
  await current(1);
  await page.mouse.move(1, 1);
  await tick(5000);
  await current(2);
  await hero.focus();
  await tick(6000);
  await current(2);
  await page.keyboard.press("ArrowRight");
  await current(0);
  await page.keyboard.press("ArrowLeft");
  await current(2);
  await button("Ảnh sau").click();
  await current(0);
  await button("Từng sợi mây.").click();
  await current(1);
  await button("Tạm dừng trình chiếu").click();
  await page.mouse.move(1, 1);
  await page.locator("#query").focus();
  await tick(6500);
  await current(1);
  await button("Phát trình chiếu").click();
  await page.mouse.move(1, 1);
  await page.locator("#query").focus();
  await tick(5000);
  await current(2);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await button("Phát trình chiếu").waitFor();
  await tick(7000);
  await current(2);
  console.log(
    "Timing, hover, focus, arrows, dots, pause, resume and reduced motion passed",
  );
  await page.close();
  const p = await browser.newPage({
    viewport: { width: 1440, height: 1050 },
    reducedMotion: "no-preference",
  });
  p.setDefaultTimeout(7000);
  p.setDefaultNavigationTimeout(30000);
  p.on("pageerror", (e) => errors.push(e.message));
  async function capture(name, fullPage = false) {
    if (fullPage)
      await p.evaluate(() => {
        for (const image of document.images) image.loading = "eager";
      });
    await p.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images]
          .filter((i) => i.loading !== "lazy" || i.y < innerHeight)
          .map((i) => i.decode()),
      );
    });
    await p.waitForTimeout(300);
    await p.screenshot({
      path: "screenshots/" + name + ".png",
      fullPage,
      animations: "disabled",
    });
  }
  await p.goto(base);
  await p
    .locator('.campaign button[aria-label="Tạm dừng trình chiếu"]')
    .waitFor();
  await p.locator(".campaign").hover();
  await capture("home-1440");
  await capture("home-full", true);
  await p.locator(".tile").first().hover();
  await p.waitForTimeout(300);
  const style = await p
    .locator(".tile")
    .first()
    .evaluate((el) => [
      getComputedStyle(el).boxShadow,
      getComputedStyle(el).transform,
    ]);
  console.log(style);
  assert.match(style[0], /0\.8px 20px/);
  assert.match(style[1], /0, -2\)/);
  await p
    .locator(".tile")
    .first()
    .evaluate((el) => el.scrollIntoView({ block: "center" }));
  await p.locator(".tile").first().hover();
  await capture("card-hover");
  await p.mouse.move(1, 1);
  await p.goto(base + "/products?made=1");
  await p.locator(".inclusiveIntro").waitFor();
  assert.equal(await p.locator(".tile").count(), 7);
  await capture("inclusive");
  await p.locator(".inclusiveIntro a").click();
  await p.waitForURL("**/community?story=vai");
  for (const width of [390, 320, 680, 768, 1024, 1440]) {
    await p.setViewportSize({ width, height: 900 });
    for (const route of ["/", "/products?made=1"]) {
      await p.goto(base + route);
      await p.waitForSelector('html[style*="font-size"]', {
        state: "attached",
      });
      if (width === 390)
        await capture(route === "/" ? "home-390" : "inclusive-390");
      if (route === "/") {
        await p.evaluate(() => document.fonts.ready);
        const heights = [];
        for (let i = 0; i < 3; i++) {
          await p.locator(".pager button").nth(i).click();
          heights.push(
            await p.locator(".campaign").evaluate((el) => el.offsetHeight),
          );
        }
        assert.equal(new Set(heights).size, 1, "Carousel height at " + width);
      }
      for (const size of [100, 200]) {
        await p.evaluate(
          (s) => (document.documentElement.style.fontSize = s + "%"),
          size,
        );
        assert.equal(
          await p.evaluate(
            () => document.documentElement.scrollWidth - innerWidth,
          ),
          0,
          route + " " + width + " " + size,
        );
      }
    }
  }
  assert.deepEqual(errors, []);
  console.log("Screenshots, inclusive story link and reflow passed");
} finally {
  await browser.close();
}
