import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { mkdir, writeFile, readFile } from "node:fs/promises";
const folder = "screenshots/sitemap";
await mkdir(folder, { recursive: true });
const base = process.env.APP_URL || "http://127.0.0.1:3000";
const routes = {
  home: "/",
  categories: "/categories",
  industry: "/category?categoryId=C04",
  headphones: "/products?categoryId=C04-03-01",
  search: "/products?q=tai+nghe",
  inclusive: "/inclusive",
  made: "/products?made=1",
  owned: "/inclusive/owned",
  benefit: "/inclusive/benefiting",
  stories: "/stories",
  story: "/stories/detail?id=business",
  collections: "/collections",
  collection: "/collections/detail?category=Thủ+công",
  offers: "/offers",
  stores: "/stores",
  store: "/store?shop=Nhà+Mây&tab=about",
  reviews: "/store?shop=Nhà+Mây&tab=reviews",
  product: "/product/32",
  trust: "/trust",
  policy: "/policy",
  about: "/about",
  impact: "/impact",
  contact: "/contact",
  help: "/help",
  report: "/help?view=new&topic=verification",
  tickets: "/help?view=tickets",
  account: "/account",
  auth: "/auth",
  cart: "/cart",
  checkout: "/checkout",
  orders: "/orders",
  shared: "/shared",
  saved: "/saved",
  messages: "/messages",
  business: "/business",
  catalogue: "/business/catalogue",
  rfq: "/rfq",
  seller: "/seller",
  onboarding: "/sell",
  claims: "/seller?section=claims",
  sellerShop: "/seller?section=shop",
  sellerProducts: "/seller?section=products",
  sellerOrders: "/seller?section=orders",
  service: "/seller?section=service",
  finance: "/seller?section=finance",
  helper: "/seller?section=helper",
  adminLogin: "/admin?section=login",
  sessions: "/academy?view=sessions",
  lesson: "/academy?lesson=listing",
  resources: "/community?view=resources",
  article: "/help?view=article&id=orders",
  academy: "/academy",
  courses: "/academy?view=courses",
  community: "/community",
  board: "/community?view=board",
  admin: "/admin",
  adminOrders: "/admin?section=orders",
  ...Object.fromEntries(
    "addresses payment privacy preferences following viewed vouchers returns register recover"
      .split(" ")
      .map((n) => [n, "/account?view=" + n]),
  ),
  ...Object.fromEntries(
    "verify people catalogue content finance support moderation learning reporting journal access"
      .split(" ")
      .map((n) => ["admin-" + n, "/admin?section=" + n]),
  ),
};
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});
const issues = [],
  results = [];
try {
  const context = await browser.newContext({ reducedMotion: "reduce" });
  const p = await context.newPage();
  p.setDefaultTimeout(8500);
  p.on("pageerror", (e) => issues.push([p.url(), e.message.slice(0, 150)]));
  for (const [name, path] of Object.entries(routes)) {
    if (process.env.ONLY && !process.env.ONLY.split(",").includes(name))
      continue;
    try {
      await p.setViewportSize({ width: 1440, height: 960 });
      await p.goto(base + path, { timeout: 30000 });
      if (path.startsWith("/seller")) {
        const enter = p.getByRole("button", { name: "Mở tài khoản mẫu Nhà Mây" });
        const sidebar = p.locator(".seller-sidebar");
        await enter.or(sidebar).waitFor();
        if (await enter.isVisible()) await enter.click();
        await sidebar.waitFor();
      } else if (path === "/sell") {
        await p.getByRole("heading", { level: 1 }).waitFor();
        await p.evaluate(() => localStorage.removeItem("enab.buyer-session"));
        await p.reload();
        await p.getByRole("heading", { name: "Điều kiện bán hàng" }).waitFor();
      }
      await p.waitForSelector('html[style*="font-size"]', {
        state: "attached",
      });
      await p.waitForTimeout(95);
      await p.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(
          Array.from(document.images, async (img) => {
            img.loading = "eager";
            await img.decode();
          }),
        );
      });
      const title =
        (await p
          .locator("main h1,#main h1")
          .first()
          .textContent({ timeout: 700 })
          .catch(() => null)) || name;
      for (const width of [1440, 390, 320]) {
        await p.setViewportSize({ width, height: width === 1440 ? 960 : 850 });
        await p.waitForTimeout(75);
        if (width !== 320) {
          const shot = async (loc, file) =>
            loc.screenshot({
              path: folder + "/" + file + "-" + width + ".jpg",
              quality: 84,
              animations: "disabled",
              ...(loc === p ? { fullPage: true } : {}),
            });
          if (name === "home") {
            await p.evaluate(() => window.scrollTo(0, 0));
            const clip = await p.locator(".ds-pair").boundingBox();
            await p.screenshot({
              path: folder + "/homepage-panels-" + width + ".jpg",
              clip,
              fullPage: true,
              quality: 90,
              animations: "disabled",
            });
          }
          await shot(p, name);
        }
        for (const size of width === 320 ? [100, 200] : [100]) {
          const leak = await p.evaluate((size) => {
            document.documentElement.style.fontSize = size + "%";
            if (document.documentElement.scrollWidth <= innerWidth + 1)
              return "";
            return [
              document.documentElement.scrollWidth - innerWidth,
              ...[...document.querySelectorAll("body *")]
                .filter(
                  (el) => el.getBoundingClientRect().right > innerWidth + 1,
                )
                .slice(0, 3)
                .map((el) => el.className + " " + el.tagName),
            ];
          }, size);
          if (leak) issues.push([name, width, size, leak]);
        }
      }
      results.push({ name, path, title });
      if (
        process.env.A11Y === "1" ||
        process.env.A11Y?.split(",").includes(name)
      ) {
        await p.evaluate(
          () => (document.documentElement.style.fontSize = "100%"),
        );
        const axe = await new AxeBuilder({ page: p })
          .withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"])
          .analyze();
        for (const v of axe.violations)
          issues.push([
            name,
            v.id,
            v.nodes[0].target,
            v.nodes[0].failureSummary.slice(0, 115),
          ]);
      }
      console.log(name, JSON.stringify(issues.filter((x) => x[0] === name)));
    } catch (e) {
      issues.push([name, e.message.slice(0, 240)]);
      console.log("ERROR", issues.at(-1));
    }
  }
  if (process.env.ONLY) {
    const old = JSON.parse(
      await readFile(folder + "/pages.json", "utf-8").catch(() => "[]"),
    );
    for (const row of old)
      if (!results.some((r) => r.name === row.name)) results.push(row);
    const order = Object.keys(routes);
    results.sort((a, b) => order.indexOf(a.name) - order.indexOf(b.name));
  }
  await writeFile(
    folder + "/pages.json",
    JSON.stringify(results, null, 2) + "\n",
  );
  console.log(
    "Gallery pages",
    results.length,
    "issues",
    JSON.stringify(issues),
  );
  if (issues.length) process.exitCode = 1;
} finally {
  await browser.close();
}
