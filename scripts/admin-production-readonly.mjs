// Public checks only, no cookies, tokens or mutations.
const base = "https://enab-e-commerce-platform.vercel.app";
const pages = [
  "/",
  "/admin",
  "/admin/portal",
  "/admin?section=orders",
  "/admin?section=channel-preview",
  "/support",
  "/account?view=signin",
  "/seller",
  "/academy",
  "/community",
];
const publicPaths = [
  "health",
  "products",
  "academy/public/catalog",
  "academy/public/workshops",
  "cms/public?channel=marketplace",
  "community/public/board",
  "workspace/categories",
  "workspace/help/articles",
];
const restricted = [
  "admin/access",
  "admin/summary",
  "admin/people",
  "admin/requests",
  "admin/practice",
  "admin/options/physical",
  "admin/tables/buyers",
  "admin/tables/sessions",
  "admin/tables/payment-callbacks",
  "admin/tables/course-categories",
  "admin/tables/b2b-review-cases",
  "admin/tables/guidance",
  "admin/tables/physical",
  "admin/tables/beneficiaries",
  "admin/tables/community-accounts",
  "workspace/tickets",
  "academy/mine",
  "cms/entries",
  "b2b/mine",
  "community/mine",
  "commerce/cart",
  "inbox/conversations",
];
const queue = [
  ...pages.map((p) => [p, 200]),
  ...publicPaths.map((p) => ["/api/backend/" + p, 200]),
  ...restricted.map((p) => ["/api/backend/" + p, 401]),
];
const total = queue.length,
  failures = [];
let products = 0;
async function worker() {
  while (queue.length) {
    const [path, expected] = queue.shift();
    try {
      const r = await fetch(base + path, {
        redirect: "manual",
        credentials: "omit",
        signal: AbortSignal.timeout(30000),
      });
      if (r.status !== expected)
        failures.push({ path, status: r.status, expected });
      if (path === "/api/backend/products" && r.ok) {
        const data = await r.json();
        products = data.length;
        if (!products) failures.push({ path, empty: true });
      } else if (path === "/admin/portal" && r.ok) {
        if (!(await r.text()).includes("trang quản trị"))
          failures.push({ path, missingBookmark: true });
      } else if (path.startsWith("/api/") && r.ok) {
        await r.json();
      } else await r.body?.cancel();
    } catch (e) {
      failures.push({ path, error: e.cause?.code ?? e.name });
    }
  }
}
await Promise.all(Array.from({ length: 4 }, worker));
console.log({ total, products, failures });
if (failures.length) process.exitCode = 1;
