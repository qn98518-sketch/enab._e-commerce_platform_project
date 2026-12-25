import { chromium } from "playwright";
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
const html = readFileSync("apps/api/admin-local/portal.html", "utf8");
const web = "apps/web/app/admin/portal/";
mkdirSync(web, { recursive: true });
mkdirSync("apps/api/operations", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.ADMIN_BROWSER || "msedge",
});
try {
  const page = await browser.newPage();
  await page.route("**/*", (r) => r.abort());
  await page.setContent(html);
  const spec = await page.evaluate(() => ({
    groups: GROUPS,
    screens: Object.values(SCREENS).map((s) => ({
      id: s.id,
      group: s.group,
      title: s.title,
      desc: s.desc,
      labels: s.labels,
      create: !!s.create,
      actions: s.actions.map((a) => ({ ...a, from: a.from || [] })),
      related: s.related || [],
      warning: s.warning || "",
      initial: s.data[0]?.at(-1) || "Bản nháp",
      permissions: Object.fromEntries(
        GROUPS.map((g) => [
          g.role,
          ["view", "edit", "action"].filter((k) => permValue(g.role, s, k)),
        ]),
      ),
    })),
  }));
  writeFileSync(
    "apps/api/operations/spec.json",
    JSON.stringify(spec, null, 2) + "\n",
  );
  writeFileSync(
    web + "prototype.css",
    html.match(/<style>([\s\S]*?)<\/style>/)[1] + "\n",
  );
  writeFileSync(
    "apps/web/public/admin-brand.png",
    Buffer.from(await page.evaluate(() => LOGO.split(",")[1]), "base64"),
  );
  console.log(spec.screens.length, spec.groups.length);
} finally {
  await browser.close();
}
