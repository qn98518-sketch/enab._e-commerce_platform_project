import { chromium } from "playwright";
import { AxeBuilder } from "@axe-core/playwright";
import assert from "node:assert/strict";

const base = process.env.APP_URL || "http://localhost:3000";
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
const findings = [];
async function inspect(role, path) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: "reduce" });
  const page = await context.newPage();
  if (role) {
    await page.goto(base + "/sign-in", { waitUntil: "networkidle" });
    await page.getByRole("button", { name: role }).click();
  }
  await page.goto(base + path, { waitUntil: "networkidle" });
  const result = await new AxeBuilder({ page }).analyze();
  const serious = result.violations.filter((violation) => ["serious", "critical"].includes(violation.impact));
  for (const violation of serious) findings.push(`${path}: ${violation.id}: ${violation.nodes.map((node) => node.target.join(" ")).join(", ")}`);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
  if (overflow) findings.push(`${path}: horizontal page overflow`);
  await context.close();
}
try {
  await inspect(null, "/sign-in");
  await inspect("Người mua thử nghiệm", "/messages?shop=Nh%C3%A0%20M%C3%A2y");
  await inspect("Người mua thử nghiệm", "/support");
  await inspect("Người bán thử nghiệm", "/review");
  await inspect("Người duyệt thử nghiệm", "/help-admin");
  await inspect("Người duyệt thử nghiệm", "/category-rules");
  await inspect("Người quản lý chính sách thử nghiệm", "/policy-admin");
  assert.deepEqual(findings, []);
  console.log("Mobile screens: no serious or critical automated axe findings or page overflow.");
} finally { await browser.close(); }
