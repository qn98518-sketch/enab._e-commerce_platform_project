import { chromium } from "playwright";
import assert from "node:assert/strict";

const base = process.env.APP_URL || "http://127.0.0.1:3000";
const browser = await chromium.launch({
  executablePath: process.env.BROWSER_BIN || "/usr/bin/brave",
  args: ["--no-sandbox"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1440, height: 950 },
  });
  const account = await context.newPage();
  await account.goto(base + "/account?view=privacy");
  const privateData = {
    "enab.buyer-session": "old@example.test",
    "enab.name": "Private display name",
    "enab.addresses": [{ name: "Private contact" }],
    "enab.orders": [],
    "enab:seller:draft": { name: "Private draft" },
    "enab:seller:onboarding:old%40example.test": {
      name: "Private application",
    },
    "enab-inbox-v1": [],
    "enab-rfqs-v1": [],
  };
  await account.evaluate((records) => {
    for (const [key, value] of Object.entries(records))
      localStorage.setItem(key, JSON.stringify(value));
    localStorage.setItem("enab.contrast", "true");
    localStorage.setItem("enab.published", "[]");
    localStorage.setItem(
      "enab:seller:shop:nha-may",
      JSON.stringify({ fields: { name: "Public shop" } }),
    );
    localStorage.setItem("unrelated-app", "keep");
  }, privateData);
  await account.reload();
  const otherTab = await context.newPage();
  await otherTab.goto(base + "/account?view=profile");
  await otherTab.getByText(/old@example\.test/).waitFor();
  await context.setOffline(true);
  await account
    .getByRole("button", { name: "Đăng xuất tài khoản dùng thử" })
    .click();
  await account.getByRole("link", { name: "Đăng nhập dùng thử" }).waitFor();
  await otherTab.getByText(/old@example\.test/).waitFor({ state: "detached" });
  const remaining = await account.evaluate(() => Object.keys(localStorage));
  for (const key of Object.keys(privateData))
    assert.ok(!remaining.includes(key), key);
  for (const key of [
    "enab.published",
    "enab.contrast",
    "enab:seller:shop:nha-may",
    "unrelated-app",
  ])
    assert.ok(remaining.includes(key), key);
  if (process.env.EVIDENCE) {
    await account.screenshot({
      path: process.env.EVIDENCE + "/b08-offline-logout.jpg",
      quality: 85,
    });
  }

  await context.setOffline(false);
  await account.goto(base + "/account?view=signin");
  await account.getByRole("textbox", { name: /email/i }).waitFor();
  await account.evaluate(() => {
    localStorage.setItem(
      "enab.buyer-session",
      JSON.stringify("old@example.test"),
    );
    localStorage.setItem("enab.name", JSON.stringify("Private display name"));
  });
  await account
    .getByRole("textbox", { name: /email/i })
    .fill("new@example.test");
  await account.getByRole("button", { name: /đăng nhập/i }).click();
  await account.waitForURL(base + "/account");
  await account.goto(base + "/account?view=profile");
  await account.getByText(/new@example\.test/).waitFor();
  assert.equal(
    await account.evaluate(() => localStorage.getItem("enab.name")),
    null,
  );
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(base + "/account?view=signin");
  await guest.evaluate(() => {
    localStorage.setItem("enab.cart", JSON.stringify({ 1: 2 }));
    localStorage.setItem(
      "enab.orders",
      JSON.stringify([{ name: "Guest delivery details" }]),
    );
  });
  await guest
    .getByRole("textbox", { name: /email/i })
    .fill("guest@example.test");
  await guest.getByRole("button", { name: /đăng nhập/i }).click();
  await guest.waitForURL(base + "/account");
  assert.deepEqual(
    await guest.evaluate(() => JSON.parse(localStorage.getItem("enab.cart"))),
    { 1: 2 },
  );
  assert.equal(
    await guest.evaluate(() => localStorage.getItem("enab.orders")),
    null,
  );
  console.log(
    "Offline logout cleared private records, reset a second tab and preserved public data. Account switch passed.",
  );
} finally {
  await browser.close();
}
