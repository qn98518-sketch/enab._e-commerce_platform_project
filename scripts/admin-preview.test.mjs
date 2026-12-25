import { chromium } from "playwright";
import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
const browser = await chromium.launch({
  channel: process.env.ADMIN_BROWSER || "msedge",
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 960 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const url = process.env.ADMIN_TEST_URL;
  const origin = new URL(url).origin;
  assert.equal(origin, "http://127.0.0.1:4312");
  assert.equal((await page.request.get(origin)).status(), 401);
  await page.goto(url);
  await page.evaluate(() => previewPending);
  const reference = await browser.newPage({ viewport: page.viewportSize() });
  await reference.route("**/*", (route) =>
    route.fulfill({
      path: "apps/api/admin-local/portal.html",
      contentType: "text/html",
    }),
  );
  await reference.goto("http://reference.invalid/");
  const screens = await reference.evaluate(() =>
    Object.values(SCREENS).map((s) => ({
      id: s.id,
      group: s.group,
      title: s.title,
      actions: s.actions,
      create: s.create,
      role: groupOf(s).role,
      labels: s.labels,
    })),
  );
  assert.equal(screens.length, 150);
  const groups = new Set(screens.map((s) => s.group));
  assert.equal(groups.size, 11);
  const matrix = await reference.evaluate(() => {
    const roles = GROUPS.map((g) => g.role);
    return (
      [
        "# V1.3 default permissions",
        "",
        "V = view, E = edit, A = action. Individual actions, session, row scope, editor availability and overrides also apply. Demo rules only.",
        "",
        "|Screen|" + roles.join("|") + "|",
        "|---|" + "---|".repeat(roles.length),
        ...Object.values(SCREENS).map(
          (s) =>
            "|" +
            s.id +
            "|" +
            roles
              .map(
                (role) =>
                  ["view", "edit", "action"]
                    .filter((k) => permValue(role, s, k))
                    .map((k) => k[0].toUpperCase())
                    .join("") || "—",
              )
              .join("|") +
            "|",
        ),
      ].join("\n") + "\n"
    );
  });
  if (process.env.ADMIN_REFERENCE)
    writeFileSync("docs/admin/permissions.md", matrix);
  const lines = [
    "# V1.3 screen and transition inventory",
    "",
    "Default prototype role. Catalog also reads stores. Custom permissions and row scope may override defaults. These are UI rules only.",
    "",
  ];
  for (const group of groups) {
    lines.push(
      "## " + group,
      "",
      "| Route | Screen | Role | Editor | Actions (source → target) |",
      "|---|---|---|---|---|",
    );
    for (const s of screens.filter((s) => s.group === group)) {
      const actions = s.actions
        .map(
          (a) =>
            a.label +
            " (" +
            (a.from || []).join(", ") +
            " → " +
            (a.next || "workflow") +
            ")",
        )
        .join("<br>");
      lines.push(
        [
          "",
          "#" + s.id,
          s.title,
          s.role,
          s.create ? "yes" : "—",
          actions || "—",
          "",
        ].join("|"),
      );
    }
    lines.push("");
  }
  if (process.env.ADMIN_REFERENCE)
    writeFileSync("docs/admin/screens.md", lines.join("\n"));
  for (const width of [1440, 390]) {
    for (const p of [reference, page])
      await p.setViewportSize({ width, height: 960 });
    for (const id of ["dashboard", ...screens.map((s) => s.id)]) {
      const render = (p) =>
        p.evaluate((id) => {
          history.replaceState(null, "", "#" + id);
          route();
          const main = document.getElementById("main");
          return [
            current,
            main.innerText.length,
            main.scrollWidth,
            main.scrollHeight,
            document.querySelector("h1")?.innerText,
          ];
        }, id);
      const [expected, actual] = await Promise.all([
        render(reference),
        render(page),
      ]);
      assert.equal(actual[0], id);
      assert.ok(actual[1] > 0);
      assert.deepEqual(
        actual,
        expected,
        id + " @" + width + " " + JSON.stringify([actual, expected]),
      );
      if (id === "dashboard" || id === "products") {
        const shot = await reference.screenshot({ animations: "disabled" });
        if (process.env.ADMIN_REFERENCE)
          writeFileSync("docs/admin/" + id + "-" + width + ".png", shot);
        assert.ok(
          shot.equals(await page.screenshot({ animations: "disabled" })),
          id + " screenshot " + width,
        );
      }
    }
    console.log(width, "all routes passed");
  }
  assert.deepEqual(errors, []);
  const transition = await page.evaluate(() => {
    history.replaceState(null, "", "#buyers");
    route();
    const row = R("buyers")[0];
    const action = SCREENS.buyers.actions.find((a) =>
      a.from.includes(recStatus(row)),
    );
    confirmAction("buyers", 0, action.key);
    return {
      next: action.next,
      before: recStatus(row),
      count: state.audit.length,
    };
  });
  const submit = page.locator('button[form="actionForm"]');
  await submit.click({ timeout: 2000 });
  assert.equal(
    await page.evaluate(() => recStatus(R("buyers")[0])),
    transition.before,
  );
  await page.locator("#reason").fill("Kiểm tra hồ sơ mẫu");
  await submit.click();
  await page.evaluate(() => previewPending);
  await page.reload();
  assert.equal(
    await page.evaluate(() => recStatus(R("buyers")[0])),
    transition.next,
  );
  assert.ok((await page.evaluate(() => state.audit.length)) > transition.count);
  assert.equal(
    await page.evaluate(() => {
      const old = state.role;
      if (!switchRole12("catalog")) return false;
      const ok = allowed(SCREENS.stores) && !allowed(SCREENS.buyers);
      switchRole12(old);
      return ok;
    }),
    true,
  );
  console.log(
    "Buyer transition, mandatory reason, audit and catalog role passed",
  );
  await page.evaluate(async () => {
    state.settings.large = true;
    persist();
    await previewPending;
  });
  await page.reload();
  assert.equal(await page.evaluate(() => state.settings.large), true);
  const data = await page.evaluate(() => workspace.data);
  const headers = { Origin: origin };
  assert.equal(
    (
      await page.request.put(origin + "/workspace", {
        headers,
        data: { revision: 0, data },
      })
    ).status(),
    409,
  );
  assert.equal(
    (
      await page.request.put(origin + "/workspace", { headers, data: {} })
    ).status(),
    400,
  );
  await page.evaluate(async () => {
    state.settings.large = false;
    persist();
    await previewPending;
  });
  console.log("Persistence, authorization, conflict and validation passed");
} finally {
  await browser.close();
}
