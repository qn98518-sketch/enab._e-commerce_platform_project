import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";

import { createServer, request } from "node:http";
import { once } from "node:events";
const upstream = new URL(process.env.APP_URL || "http://127.0.0.1:3294");
assert.equal(upstream.hostname, "127.0.0.1");
// Close a test-only local proxy so even service-worker fetches lose connectivity.
const proxy = createServer((req, res) => {
  const upstreamRequest = request(
    {
      hostname: upstream.hostname,
      port: upstream.port,
      path: req.url,
      method: req.method,
      headers: req.headers,
    },
    (response) => {
      res.writeHead(response.statusCode, response.headers);
      response.pipe(res);
    },
  );
  upstreamRequest.on("error", () => res.destroy());
  req.pipe(upstreamRequest);
});
proxy.listen(0, "127.0.0.1");
await once(proxy, "listening");
const base = "http://127.0.0.1:" + proxy.address().port;
const profile = await mkdtemp(join(tmpdir(), "enab-restart-"));
const launch = (offline) =>
  chromium.launchPersistentContext(profile, {
    executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
    offline,
    args: ["--no-sandbox"],
    viewport: { width: 390, height: 844 },
  });
let context;
try {
  context = await launch(false);
  let page = await context.newPage();
  page.setDefaultTimeout(12000);
  await page.goto(base + "/account?view=privacy");
  await page.waitForFunction(
    () =>
      navigator.serviceWorker.controller ||
      navigator.serviceWorker.getRegistration().then((r) => r?.active),
  );
  await page.evaluate(() => {
    localStorage.setItem(
      "enab.buyer-session",
      JSON.stringify("tester@example.test"),
    );
    localStorage.setItem("enab.name", JSON.stringify("Old demo identity"));
    localStorage.setItem(
      "enab:seller:draft",
      JSON.stringify({ name: "Old private draft" }),
    );
    localStorage.setItem("enab.orders", JSON.stringify([{ id: "Old order" }]));
  });
  await page.reload();
  const logout = page.getByRole("button", {
    name: "Đăng xuất tài khoản dùng thử",
  });
  await logout.waitFor();
  await context.setOffline(true);
  await logout.click();
  await page.getByRole("link", { name: "Đăng nhập dùng thử" }).waitFor();
  await context.close();
  await new Promise((resolve) => proxy.close(resolve));
  context = await launch(true);
  page = await context.newPage();
  await page.goto(base + "/orders", { timeout: 15000 });
  assert.equal(await page.title(), "Mất kết nối");
  assert.deepEqual(
    await page.evaluate(() =>
      [
        "enab.buyer-session",
        "enab.name",
        "enab:seller:draft",
        "enab.orders",
      ].filter((k) => localStorage.getItem(k) !== null),
    ),
    [],
  );
  if (process.env.EVIDENCE)
    await page.screenshot({
      path: process.env.EVIDENCE + "/offline-restart.jpg",
    });
  console.log("Signed out offline and verified a cold browser restart");
} finally {
  if (proxy.listening) proxy.close();
  await context?.close();
  await rm(profile, { recursive: true, force: true });
}
