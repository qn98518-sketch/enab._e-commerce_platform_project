import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const api = process.env.DEMO_API_URL,
  base = process.env.APP_URL;
assert.equal(process.env.ENAB_DISPOSABLE, "1");
for (const url of [api, base])
  assert.ok(["localhost", "127.0.0.1"].includes(new URL(url).hostname));
const headers = { "x-demo-role": "seller", "content-type": "application/json" };
const draft = await (
  await fetch(api + "/drafts", {
    headers,
    method: "POST",
    body: JSON.stringify({ name: "Nháp " + randomUUID() }),
  })
).json();
const url = api + "/drafts/" + draft.id;
const read = async () =>
  (await (await fetch(api + "/drafts", { headers })).json()).find(
    (d) => d.id === draft.id,
  );
const browser = await chromium.launch({
  executablePath:
    process.env.BROWSER_BIN ||
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
});
const click = (page, name) =>
  page.getByRole("button", { name, exact: true }).click();
async function session() {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 } });
  p.setDefaultTimeout(9000);
  await p.addInitScript(() =>
    sessionStorage.setItem("enab.demo-session", "seller"),
  );
  await p.goto(base + "/review", { waitUntil: "networkidle" });
  await click(
    p.locator("[data-inventory] article", { hasText: draft.data.name }),
    "Chỉnh sửa bản nháp",
  );
  return p;
}
const description = (p) => p.getByLabel("Mô tả", { exact: true });
const saved = (p) =>
  p
    .locator("#edit-product")
    .getByText("Đã lưu trên máy chủ thử nghiệm", { exact: true });
const response = (p) =>
  p.waitForResponse((r) => r.url() === url && r.request().method() === "PATCH");
try {
  const [a, b] = await Promise.all([session(), session()]);
  await description(a).fill("Bản thứ nhất");
  await click(a, "Lưu bản nháp");
  await saved(a).waitFor();
  const stale = response(b);
  await description(b).fill("Bản thứ hai");
  assert.equal((await stale).status(), 409);
  await b.locator("pre", { hasText: "Bản thứ nhất" }).waitFor();
  await b.locator("pre", { hasText: "Bản thứ hai" }).waitFor();
  assert.equal((await read()).data.description, "Bản thứ nhất");
  await click(b, "Giữ bản của tôi để lưu lại");
  assert.equal((await read()).revision, 2);
  await click(b, "Lưu bản nháp");
  await saved(b).waitFor();
  assert.equal((await read()).data.description, "Bản thứ hai");
  await b.route(url, (r) => r.abort());
  await description(b).fill("Khôi phục thủ công");
  await b.getByText("Chưa lưu", { exact: true }).waitFor();
  assert.equal((await read()).revision, 3);
  await b.unroute(url);
  let release;
  const paused = new Promise((resolve) => {
    release = resolve;
  });
  await b.route(url, async (route) => {
    await paused;
    await route.continue();
  });
  await click(b, "Thử lưu lại");
  await b.getByText("Đang lưu…", { exact: true }).waitFor();
  assert.equal(await saved(b).count(), 0);
  assert.equal((await read()).revision, 3);
  release();
  await saved(b).waitFor();
  assert.equal((await read()).data.description, "Khôi phục thủ công");
  assert.equal((await read()).revision, 4);
  console.log(
    "PASS two independent seller sessions, conflict comparison and explicit overwrite, failed save and delayed retry acknowledgement",
  );
} finally {
  await browser.close();
}
