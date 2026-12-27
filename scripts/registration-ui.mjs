// Production page, isolated fresh browser, intercepted Auth responses only.
// Never creates accounts, sends mail, logs credentials or submits cloud mutations.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { writeFileSync } from "node:fs";
const origin =
  process.env.REGISTRATION_UI_BASE ??
  "https://enab-e-commerce-platform.vercel.app";
const url = new URL(origin);
assert.ok(
  url.protocol === "https:" ||
    ["localhost", "127.0.0.1"].includes(url.hostname),
);
const email = "registration-ui@example.invalid";
const id = "00000000-0000-4000-8000-000000000001";
const user = {
  id,
  email,
  aud: "authenticated",
  role: "authenticated",
  created_at: new Date().toISOString(),
  app_metadata: { provider: "email", providers: ["email"] },
  user_metadata: {},
  identities: [
    { id, user_id: id, provider: "email", identity_data: { email } },
  ],
};
const scenarios = [
  {
    name: "invalid inputs stay on form without request",
    invalid: true,
    requests: 0,
    expected: /Vui lòng kiểm tra/,
  },
  {
    name: "new email waits for confirmation, not signed in",
    status: 200,
    body: { user, session: null },
    expected: /Yêu cầu đã được tiếp nhận/,
  },
  {
    name: "repeated unconfirmed email still waits for confirmation",
    status: 200,
    body: { user, session: null },
    expected: /Yêu cầu đã được tiếp nhận/,
  },
  {
    name: "obfuscated duplicate is not signup success",
    status: 200,
    body: { ...user, identities: [] },
    expected: /Không thể tạo tài khoản mới/,
  },
  {
    name: "explicit duplicate is an error",
    status: 422,
    body: { code: "user_already_exists", msg: "Provider details" },
    expected: /Không thể tạo tài khoản mới/,
  },
  {
    name: "rate limit is visible",
    status: 429,
    body: { code: "over_email_send_rate_limit", msg: "Provider details" },
    expected: /quá nhiều yêu cầu/,
  },
  {
    name: "mailer failure is not success",
    status: 500,
    body: { code: "unexpected_failure", msg: "Internal SMTP details" },
    expected: /Chưa thể đăng ký/,
  },
  {
    name: "empty 200 response is not success",
    status: 200,
    body: {},
    expected: /Chưa thể đăng ký/,
  },
  {
    name: "network failure is not success",
    networkFailure: true,
    expected: /Chưa thể đăng ký/,
  },
];
const browser = await chromium.launch({ channel: "chrome", headless: true });
const report = {
  base: origin,
  startedAt: new Date().toISOString(),
  mode: "isolated mocked Auth; zero live account/email writes",
  cases: [],
};
try {
  for (const item of scenarios) {
    const context = await browser.newContext({
      serviceWorkers: "block",
      viewport: { width: 1280, height: 1000 },
    });
    let calls = 0,
      cloudWrites = 0;
    await context.route("**/*.supabase.co/**", async (route) => {
      const request = route.request(),
        path = new URL(request.url()).pathname;
      if (request.method() === "OPTIONS")
        return route.fulfill({
          status: 204,
          headers: {
            "access-control-allow-origin": origin,
            "access-control-allow-headers": "*",
          },
        });
      if (path === "/auth/v1/signup") {
        calls++;
        if (item.networkFailure) return route.abort("failed");
        return route.fulfill({
          status: item.status,
          contentType: "application/json",
          headers: {
            "access-control-allow-origin": origin,
            "x-supabase-api-version": "2024-01-01",
            "access-control-expose-headers": "X-Supabase-Api-Version",
          },
          body: JSON.stringify(item.body),
        });
      }
      if (!["GET", "HEAD"].includes(request.method())) cloudWrites++;
      return route.abort("blockedbyclient");
    });
    await context.route(`${origin}/api/backend/**`, async (route) => {
      if (!["GET", "HEAD"].includes(route.request().method())) {
        cloudWrites++;
        return route.abort("blockedbyclient");
      }
      return route.continue();
    });
    const page = await context.newPage();
    try {
      await page.goto(`${origin}/account?view=register`, {
        waitUntil: "domcontentloaded",
      });
      const submit = page.getByRole("button", { name: "Đăng ký", exact: true });
      await submit.waitFor();
      if (!item.invalid) {
        await page.locator("#auth-register-name").fill("Registration UI QA");
        await page.locator("#auth-register-email").fill(email);
        await page
          .locator("#auth-register-password")
          .fill("registration-ui-fixture-only");
        await page
          .locator("#auth-register-confirm")
          .fill("registration-ui-fixture-only");
      }
      await submit.click();
      const feedback = page.locator(
        ".auth-form [role=alert], .auth-form [role=status]",
      );
      await feedback.first().waitFor({ timeout: 15000 });
      const message = (await feedback.allTextContents()).join(" ");
      assert.match(message, item.expected);
      assert.equal(calls, item.requests ?? 1);
      assert.equal(cloudWrites, 0);
      assert.equal(new URL(page.url()).searchParams.get("view"), "register");
      assert.doesNotMatch(
        message,
        /Internal SMTP|Provider details|thành công/i,
      );
      report.cases.push({
        name: item.name,
        passed: true,
        interceptedSignupRequests: calls,
      });
    } catch (error) {
      report.cases.push({
        name: item.name,
        passed: false,
        error: error.message.slice(0, 500),
        interceptedSignupRequests: calls,
        blockedUnexpectedWrites: cloudWrites,
      });
    } finally {
      await context.close();
    }
  }
} finally {
  await browser.close();
}
report.finishedAt = new Date().toISOString();
report.passed = report.cases.every((x) => x.passed);
if (process.env.REGISTRATION_UI_REPORT)
  writeFileSync(
    process.env.REGISTRATION_UI_REPORT,
    JSON.stringify(report, null, 2) + "\n",
  );
console.log(JSON.stringify(report));
if (!report.passed) process.exitCode = 1;
