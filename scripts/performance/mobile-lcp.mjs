import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium, devices } from "playwright";
import { localUrl, percentile, positiveInt } from "./measure.mjs";

const smoke = process.argv.includes("--smoke");
const repeats = positiveInt(
  process.env.ENAB_LCP_REPEATS ?? (smoke ? 1 : 30),
  "ENAB_LCP_REPEATS",
  100,
);
const app = localUrl(process.env.APP_URL || "http://127.0.0.1:3340");
const output = process.env.EVIDENCE;
const conditions = { latencyMs: 80, downMbps: 4, upMbps: 1, cpuSlowdown: 4 };
const pages = [
  { name: "home", path: "/" },
  { name: "product", path: "/product/1", heading: "Mô tả sản phẩm" },
  { name: "seller-hub", path: "/seller", heading: "Tổng quan gian hàng" },
];
const selected = process.env.ENAB_LCP_PAGE;
const targets = selected
  ? pages.filter((page) => page.name === selected)
  : pages;
if (!targets.length) throw new Error("Unknown ENAB_LCP_PAGE");
if (output) await mkdir(output, { recursive: true });
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox", "--disable-dev-shm-usage"],
});

async function capture(target, iteration) {
  const context = await browser.newContext({
    ...devices["Pixel 7"],
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  try {
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (target.name === "seller-hub") {
      await page.goto(new URL(target.path, app).href);
      await page
        .getByRole("button", { name: "Mở tài khoản mẫu Nhà Mây" })
        .click();
      await page
        .getByRole("heading", { name: target.heading, exact: true })
        .waitFor();
    }
    await cdp.send("Network.emulateNetworkConditions", {
      offline: false,
      latency: conditions.latencyMs,
      downloadThroughput: (conditions.downMbps * 1e6) / 8,
      uploadThroughput: (conditions.upMbps * 1e6) / 8,
      connectionType: "cellular4g",
    });
    await cdp.send("Emulation.setCPUThrottlingRate", {
      rate: conditions.cpuSlowdown,
    });
    await page.addInitScript(() => {
      window.enabLabLcp = 0;
      new PerformanceObserver((entries) => {
        window.enabLabLcp =
          entries.getEntries().at(-1)?.startTime ?? window.enabLabLcp;
      }).observe({ type: "largest-contentful-paint", buffered: true });
    });
    const response = await page.goto(new URL(target.path, app).href, {
      waitUntil: "load",
      timeout: 45000,
    });
    if (!response?.ok()) throw new Error(`Page failed for ${target.name}`);
    if (target.heading)
      await page
        .getByRole("heading", { name: target.heading, exact: true })
        .waitFor();
    await page.waitForFunction(() => window.enabLabLcp > 0);
    // Wait for late candidates after page load without interacting with the page.
    await page.evaluate(
      () => new Promise((resolve) => setTimeout(resolve, 2000)),
    );
    const value = Math.round(await page.evaluate(() => window.enabLabLcp));
    if (output && iteration === 0)
      await page.screenshot({
        path: join(output, target.name + ".jpg"),
        quality: 85,
        animations: "disabled",
      });
    return value;
  } finally {
    await context.close();
  }
}

try {
  const report = {};
  for (const page of targets) {
    const samples = [];
    for (let i = 0; i < repeats; i++) samples.push(await capture(page, i));
    report[page.name] = { samples, p75Ms: percentile(samples, 0.75) };
  }
  const passesLabTarget = Object.values(report).every(
    ({ p75Ms }) => p75Ms <= 2500,
  );
  console.log(
    JSON.stringify(
      {
        mode: smoke ? "smoke" : "mobile-emulation",
        browser: browser.version(),
        conditions,
        repeats,
        report,
        passesLabTarget,
      },
      null,
      2,
    ),
  );
  if (!smoke && !passesLabTarget) process.exitCode = 1;
} finally {
  await browser.close();
}
