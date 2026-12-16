import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import { spawn, execFileSync } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { resolve } from "node:path";
import { createServer } from "node:net";
const origin = "http://localhost:3210";
const base = "http://127.0.0.1:3100";
const api = resolve("apps/api"),
  web = resolve("apps/web");
const children = [];
let browser;
let fixture;
async function start(cwd, args, env, url, port) {
  const check = createServer();
  await new Promise((ok, fail) =>
    check.once("error", fail).listen(port, "127.0.0.1", () => check.close(ok)),
  );
  const child = spawn(process.execPath, args, {
    cwd,
    windowsHide: true,
    env: { ...process.env, ...env },
    stdio: ["ignore", "ignore", "inherit"],
  });
  children.push(child);
  for (let attempt = 0; attempt < 60; attempt++) {
    if (child.exitCode !== null) throw Error("Server exited");
    try {
      if ((await fetch(url, { signal: AbortSignal.timeout(2000) })).ok) return;
    } catch {}
    await delay(400);
  }
  throw Error("Server did not become ready");
}
try {
  await start(
    api,
    ["dist/main.js"],
    { NODE_ENV: "development", PORT: "3100", WEB_ORIGIN: origin },
    base + "/api/health",
    3100,
  );
  await start(
    web,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3210",
    ],
    { ENAB_LOCAL_REVIEW: "1", NODE_ENV: "production" },
    origin + "/local-seller",
    3210,
  );
  fixture = JSON.parse(
    execFileSync(process.execPath, ["dist/database/local-demo.js"], {
      cwd: api,
      windowsHide: true,
      encoding: "utf8",
    }),
  );
  const auth = { Authorization: "Bearer " + fixture.owner.token };
  const timings = [];
  for (let i = 0; i < 20; i++) {
    const then = performance.now();
    const r = await fetch(base + "/api/seller/orders", { headers: auth });
    assert.equal(r.status, 200);
    await r.json();
    timings.push(performance.now() - then);
  }
  console.log(
    "Local sequential orders p95 ms",
    timings.sort((a, b) => a - b)[18].toFixed(1),
  );
  const spec = await (await fetch(base + "/docs-json")).json();
  console.log("Documented paths", Object.keys(spec.paths).length);
  for (const path of [
    "orders",
    "delegations",
    "returns",
    "conversations",
    "finance/summary",
    "promotions",
    "reviews",
  ])
    assert(spec.paths["/api/seller/" + path]);
  browser = await chromium.launch({
    executablePath: process.env.BROWSER_BIN,
    headless: true,
  });
  const context = await browser.newContext({
    reducedMotion: "reduce",
    viewport: { width: 1280, height: 900 },
  });
  const page = await context.newPage();
  page.setDefaultTimeout(10000);
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.name));
  const results = [];
  async function audit(name) {
    const report = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"])
      .analyze();
    const issues = report.violations.map((v) => [v.id, v.nodes.length]);
    console.log(name, JSON.stringify(issues));
    results.push({ name, issues });
  }
  page.on("requestfailed", (r) =>
    console.log(
      "Request error",
      new URL(r.url()).pathname,
      r.failure()?.errorText,
    ),
  );
  page.on("response", (r) => {
    if (r.status() >= 400)
      console.log("HTTP", r.status(), new URL(r.url()).pathname);
  });
  await page.goto(origin + "/local-seller", { waitUntil: "networkidle" });
  const field = page.locator("#session");
  await field.fill("invalid");
  await field.press("Enter");
  await page.locator("#problem").waitFor();
  await page.waitForLoadState("networkidle");
  await field.fill(fixture.owner.token);
  await field.press("Enter");
  const button = (name) => page.getByRole("button", { name, exact: true });
  await button("Xác nhận đơn").waitFor();
  await audit("Local seller");
  await button("Xác nhận đơn").focus();
  await page.keyboard.press("Enter");
  await button("Chuẩn bị đơn").waitFor();
  await button("Chế độ đơn giản").click();
  await page.locator("button[aria-pressed=true]").waitFor();
  assert.equal(
    (
      await (
        await fetch(base + "/api/seller/preferences", { headers: auth })
      ).json()
    ).data.simple,
    true,
  );
  await page.setViewportSize({ width: 320, height: 800 });
  await page.addStyleTag({
    content:
      "html{font-size:200%!important} *{line-height:1.5!important;letter-spacing:.12em!important;word-spacing:.16em!important}p{margin-bottom:2em!important}",
  });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 1,
    ),
  );
  assert(
    await page
      .locator("main button")
      .evaluateAll((buttons) =>
        buttons.every((b) => b.offsetHeight >= 48 && b.offsetWidth >= 48),
      ),
  );
  await button("Ngắt kết nối").click();
  await field.waitFor();
  assert(
    !JSON.stringify(await context.storageState()).includes(fixture.owner.token),
  );
  for (const path of ["/", "/seller", "/cart"]) {
    await page.goto(origin + path, { waitUntil: "networkidle" });
    console.log(
      path,
      "overflow px",
      await page.evaluate(
        () => document.documentElement.scrollWidth - innerWidth,
      ),
    );
    await audit(path);
  }
  assert.deepEqual(errors, []);
  for (const result of results)
    assert.deepEqual(result.issues, [], result.name);
  console.log("Browser verification passed");
} finally {
  await browser?.close();
  if (fixture)
    await Promise.allSettled(
      Object.values(fixture)
        .filter((person) => person.token)
        .map((person) =>
          fetch(base + "/api/me/session", {
            method: "DELETE",
            headers: { Authorization: "Bearer " + person.token },
            signal: AbortSignal.timeout(3000),
          }),
        ),
    );
  for (const child of children.reverse()) child.kill();
}
