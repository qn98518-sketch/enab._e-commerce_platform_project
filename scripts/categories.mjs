import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

// Uses fictional documents and mutates an isolated local demo database.
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
const base = process.env.APP_URL || "http://localhost:3000";
async function call(path, role, method = "GET", body) {
  return fetch(api + path, { method, headers: { ...(role ? { "x-demo-role": role } : {}), ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
}
const name = `Thực phẩm mẫu ${randomUUID().slice(0,8)}`;
const created = await call("/drafts", "seller", "POST", { name, category: "Thực phẩm", description: "Dữ liệu giả lập", image: "/tote.jpg", alt: "Hình mẫu", sku: `FOOD-${randomUUID()}`, price: 1000, stock: 1, madeToOrderCapacity: 0 });
assert.equal(created.status, 201);
const draft = await created.json();
assert.equal((await call(`/drafts/${draft.id}/submit`, "seller", "POST", { revision: draft.revision })).status, 400);
const other = await (await call("/drafts", "seller", "POST", {})).json();
const foreign = await (await call(`/drafts/${other.id}/origin-evidence`, "seller", "POST", { filename: "foreign.pdf", content: `data:application/pdf;base64,${Buffer.from("%PDF-1.4\nOther").toString("base64")}` })).json();
let changed = await (await call(`/drafts/${draft.id}`, "seller", "PATCH", { revision: draft.revision, data: { ...draft.data, attributes: { ingredients: "Hạt mẫu" }, originEvidenceIds: [foreign.id] } })).json();
assert.equal((await call(`/drafts/${draft.id}/submit`, "seller", "POST", { revision: changed.revision })).status, 400);
changed = await (await call(`/drafts/${draft.id}`, "seller", "PATCH", { revision: changed.revision, data: { ...changed.data, originEvidenceIds: [] } })).json();
assert.equal((await call(`/drafts/${draft.id}/submit`, "seller", "POST", { revision: changed.revision })).status, 400);
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
try {
  const page = await browser.newPage();
  await page.goto(base + "/sign-in", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Người bán thử nghiệm" }).click();
  await page.goto(base + "/review", { waitUntil: "networkidle" });
  await page.locator("article", { has: page.getByRole("heading", { name, exact: true }) }).getByRole("button", { name: "Chỉnh sửa bản nháp" }).click();
  assert.equal(await page.getByLabel("Thành phần (mẫu) *").inputValue(), "Hạt mẫu");
  await page.getByLabel(/Tài liệu nguồn gốc giả lập/).setInputFiles({ name: "origin.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nFictional origin") });
  await page.getByLabel("Đính kèm origin.pdf").waitFor();
  await page.waitForFunction(() => { const button = [...document.querySelectorAll("button")].find((item) => item.textContent?.includes("Gửi phiên bản đã lưu để duyệt")); return button && !button.disabled; });
  const saved = (await (await call("/drafts", "seller")).json()).find((item) => item.id === draft.id);
  const evidenceId = saved.data.originEvidenceIds[0];
  assert.equal((await call(`/origin-evidence/${evidenceId}`, "reviewer")).status, 404);
  assert.equal((await call(`/origin-evidence/${evidenceId}`, "buyer")).status, 403);
  const submitted = page.waitForResponse((response) => response.url().endsWith(`/drafts/${draft.id}/submit`) && response.request().method() === "POST");
  await page.getByRole("button", { name: "Gửi phiên bản đã lưu để duyệt" }).click();
  const submissionResponse = await submitted;
  assert.equal(submissionResponse.status(), 201);
  const submission = await submissionResponse.json();
  assert.equal(await (await call(`/origin-evidence/${evidenceId}`, "reviewer")).text(), "%PDF-1.4\nFictional origin");
  const reviewer = await browser.newPage();
  await reviewer.goto(base + "/sign-in", { waitUntil: "networkidle" });
  await reviewer.getByRole("button", { name: "Người duyệt thử nghiệm" }).click();
  await reviewer.goto(base + "/review", { waitUntil: "networkidle" });
  const download = reviewer.waitForEvent("download");
  await reviewer.locator("article", { has: reviewer.getByRole("heading", { name, exact: true }) }).getByRole("button", { name: "origin.pdf" }).click();
  const file = await download;
  assert.equal(file.suggestedFilename(), "origin.pdf");
  assert.equal((await readFile(await file.path())).toString(), "%PDF-1.4\nFictional origin");
  assert.equal((await call(`/submissions/${submission.id}/decision`, "reviewer", "POST", { action: "approved" })).status, 201);
  assert.equal((await call(`/origin-evidence/${evidenceId}`, "reviewer")).status, 200);
  const product = (await (await call("/products")).json()).find((item) => item.id === draft.id);
  assert.equal(product.attributes.ingredients, "Hạt mẫu");
  assert.equal("originEvidenceIds" in product, false);
  const rules = await (await call("/categories")).json();
  const rule = rules.find((item) => item.name === "Thủ công");
  assert.equal((await call(`/categories/${encodeURIComponent(rule.name)}`, "buyer", "PUT", { revision: rule.revision, attributes: rule.attributes, originEvidenceRequired: false })).status, 403);
  assert.equal((await call(`/categories/${encodeURIComponent(rule.name)}`, "reviewer", "PUT", { revision: rule.revision, attributes: rule.attributes, originEvidenceRequired: false })).status, 200);
  assert.equal((await call(`/categories/${encodeURIComponent(rule.name)}`, "reviewer", "PUT", { revision: rule.revision, attributes: rule.attributes, originEvidenceRequired: false })).status, 409);
  console.log("Sample category validation, origin privacy, reviewer access and rule revision passed against PostgreSQL.");
} finally { await browser.close(); }
