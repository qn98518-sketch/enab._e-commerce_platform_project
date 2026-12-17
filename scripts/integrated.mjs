import "./require-disposable.mjs";
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";

// Run only against an isolated local demo database; this creates sample records.
const base = process.env.APP_URL || "http://localhost:3000";
const api = process.env.DEMO_API_URL || "http://127.0.0.1:4000/api";
const unique = randomUUID().slice(0, 8);
async function request(path, role, method = "GET", body) {
  const response = await fetch(api + path, { method, headers: { "x-demo-role": role, ...(body ? { "content-type": "application/json" } : {}) }, ...(body ? { body: JSON.stringify(body) } : {}) });
  if (!response.ok) throw new Error(`${method} ${path}: ${response.status} ${await response.text()}`);
  return response.json();
}
const browser = await chromium.launch({ executablePath: process.env.BROWSER_BIN || "C:/Program Files/Google/Chrome/Application/chrome.exe", args: ["--no-sandbox"] });
async function signIn(roleName) {
  const page = await browser.newPage();
  await page.goto(base + "/sign-in", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: roleName }).click();
  return page;
}
try {
  const policyOwner = await signIn("Người quản lý chính sách thử nghiệm");
  await policyOwner.goto(base + "/policy-admin", { waitUntil: "networkidle" });
  const policyTitle = `Điều khoản mẫu ${unique}`;
  await policyOwner.getByLabel("Loại chính sách").selectOption("terms");
  await policyOwner.getByLabel("Tiêu đề").fill(policyTitle);
  await policyOwner.getByLabel("Nội dung mẫu").fill("Nội dung giả lập để kiểm tra phiên bản.");
  await policyOwner.getByLabel("Mã phiên bản").fill(`v-${unique}`);
  await policyOwner.getByLabel("Đơn vị phụ trách").fill("Đơn vị thử nghiệm");
  const time = new Date(Date.now() - 5000);
  await policyOwner.getByLabel("Thời điểm hiệu lực").fill(new Date(time.getTime() - time.getTimezoneOffset() * 60000).toISOString().slice(0, 19));
  const createdPolicyResponse = policyOwner.waitForResponse((response) => response.url().endsWith("/policies/drafts") && response.request().method() === "POST");
  await policyOwner.getByRole("button", { name: "Tạo bản nháp" }).click();
  const createdPolicy = await (await createdPolicyResponse).json();
  assert.equal((await request("/policies", "buyer")).some((policy) => policy.id === createdPolicy.id), false);
  const policyApproval = policyOwner.waitForResponse((response) => response.url().endsWith(`/policies/${createdPolicy.id}/approve`) && response.request().method() === "POST");
  await policyOwner.locator("article", { has: policyOwner.getByRole("heading", { name: `${policyTitle} · v-${unique}` }) }).getByRole("button", { name: "Duyệt phiên bản mẫu" }).click();
  assert.equal((await policyApproval).ok(), true);
  assert.equal((await request("/policies", "buyer")).some((policy) => policy.id === createdPolicy.id), true);
  const name = `Túi duyệt thử ${unique}`;
  const draft = await request("/drafts", "seller", "POST", { name, category: "Thủ công", description: "Dữ liệu thử nghiệm", image: "/tote.jpg", alt: "Túi thử", sku: `TEST-${unique}`, price: 1000, stock: 2, madeToOrderCapacity: 0 });
  await request(`/drafts/${draft.id}/submit`, "seller", "POST", { revision: draft.revision });
  assert.equal((await request("/products", "buyer")).some((p) => p.id === draft.id), false);
  const reviewer = await signIn("Người duyệt thử nghiệm");
  await reviewer.goto(base + "/review", { waitUntil: "networkidle" });
  const approvedResponse = reviewer.waitForResponse((response) => response.url().includes("/submissions/") && response.url().endsWith("/decision") && response.request().method() === "POST");
  await reviewer.locator("article", { has: reviewer.getByRole("heading", { name }) }).getByRole("button", { name: "Duyệt sản phẩm" }).click();
  assert.equal((await approvedResponse).ok(), true);
  assert.equal((await request("/products", "buyer")).some((p) => p.id === draft.id), true);
  await reviewer.goto(base + "/help-admin", { waitUntil: "networkidle" });
  const guideTitle = `Hướng dẫn mẫu ${unique}`;
  await reviewer.getByLabel("Loại bài").selectOption("guide");
  await reviewer.getByLabel("Chủ đề").fill("Hỗ trợ mẫu");
  await reviewer.getByLabel("Tiêu đề").fill(guideTitle);
  await reviewer.getByLabel("Nội dung").fill("Bước 1: Nội dung giả lập.\nBước 2: Xem https://example.com.");
  const guideCreated = reviewer.waitForResponse((response) => response.url().endsWith("/help/admin") && response.request().method() === "POST");
  await reviewer.getByRole("button", { name: "Tạo bài nháp" }).click();
  const guide = await (await guideCreated).json();
  assert.equal((await request("/help/articles", "buyer")).some((article) => article.id === guide.id), false);
  const guidePublished = reviewer.waitForResponse((response) => response.url().endsWith(`/help/admin/${guide.id}/publish`) && response.request().method() === "POST");
  await reviewer.locator("article", { has: reviewer.getByRole("heading", { name: guideTitle }) }).getByRole("button", { name: "Duyệt và đăng" }).click();
  assert.equal((await guidePublished).ok(), true);

  const seller = await signIn("Người bán thử nghiệm");
  await seller.goto(base + "/review", { waitUntil: "networkidle" });
  await seller.getByLabel("Tên ngân hàng mẫu").fill("Ngân hàng giả lập");
  await seller.getByLabel("Số tài khoản mẫu").fill("TEST-12345678");
  await seller.getByLabel("Nhập XACNHAN để xác nhận thao tác thử nghiệm").fill("XACNHAN");
  const payoutSaved = seller.waitForResponse((response) => response.url().endsWith("/payout-settings") && response.request().method() === "POST");
  await seller.getByRole("button", { name: "Lưu thông tin nhận tiền mẫu" }).click();
  assert.equal((await payoutSaved).ok(), true);
  await seller.getByText("Đã lưu: Ngân hàng giả lập · •••• 5678").waitFor();
  const shopName = `Nhà Mây thử ${unique}`;
  await seller.getByLabel("Tên gian hàng").fill(shopName);
  await seller.getByLabel("Giới thiệu").fill("Giới thiệu gian hàng thử nghiệm");
  const shopSaved = seller.waitForResponse((response) => response.url().endsWith("/shops/profile") && response.request().method() === "PATCH");
  await seller.getByRole("button", { name: "Lưu hồ sơ gian hàng" }).click();
  assert.equal((await shopSaved).ok(), true);
  const shopSubmitted = seller.waitForResponse((response) => response.url().endsWith("/shops/profile/submit") && response.request().method() === "POST");
  await seller.getByRole("button", { name: "Gửi hồ sơ gian hàng để duyệt" }).click();
  assert.equal((await shopSubmitted).ok(), true);
  await reviewer.goto(base + "/review", { waitUntil: "networkidle" });
  const shopApproved = reviewer.waitForResponse((response) => response.url().endsWith("/shops/demo-seller/profile/decision") && response.request().method() === "POST");
  await reviewer.getByRole("button", { name: "Duyệt hồ sơ gian hàng" }).click();
  assert.equal((await shopApproved).ok(), true);
  assert.equal((await request("/shops/demo-seller/profile", "buyer")).name, shopName);
  const applicant = `Người bán mẫu ${unique}`;
  const applicationForm = seller.locator("form", { has: seller.getByRole("heading", { name: "Tạo hồ sơ người bán thử nghiệm" }) });
  await applicationForm.getByLabel("Tên người bán").fill(applicant);
  await applicationForm.getByRole("button", { name: "Tạo bản nháp hồ sơ" }).click();
  const application = seller.locator("article", { has: seller.getByRole("heading", { name: applicant }) });
  await application.getByLabel(/Thêm tệp ảnh hoặc PDF/).setInputFiles({ name: "evidence.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nFictional evidence") });
  await application.getByRole("button", { name: "evidence.pdf" }).waitFor();
  await application.getByRole("button", { name: "Gửi hồ sơ để duyệt" }).click();
  const policyGate = seller.locator(".policy-gate");
  await policyGate.getByRole("heading", { name: "Xem chính sách trước khi tiếp tục" }).waitFor();
  for (const details of await policyGate.locator("details").all()) {
    await details.locator("summary").click();
    await details.locator(".policy-scroll").evaluate((element) => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event("scroll", { bubbles: true })); });
  }
  const applicationSubmit = seller.waitForResponse((response) => response.url().includes("/seller-applications/") && response.url().endsWith("/submit") && response.request().method() === "POST");
  await policyGate.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  assert.equal((await applicationSubmit).ok(), true);
  assert.equal((await request("/policies/acceptances", "seller")).some((acceptance) => acceptance.policy_version_id === createdPolicy.id), true);
  await reviewer.reload({ waitUntil: "networkidle" });
  const applicantReview = reviewer.locator("article", { has: reviewer.getByRole("heading", { name: applicant }) });
  const download = reviewer.waitForEvent("download");
  await applicantReview.getByRole("button", { name: "evidence.pdf" }).click();
  const evidenceDownload = await download;
  assert.equal(evidenceDownload.suggestedFilename(), "evidence.pdf");
  assert.equal((await readFile(await evidenceDownload.path())).toString(), "%PDF-1.4\nFictional evidence");
  const applicationApproval = reviewer.waitForResponse((response) => response.url().includes("/seller-applications/") && response.url().endsWith("/decision") && response.request().method() === "POST");
  await applicantReview.getByRole("button", { name: "Duyệt", exact: true }).click();
  assert.equal((await applicationApproval).ok(), true);
  const newPolicy = await request("/policies/drafts", "policy-owner", "POST", { policyKey: "terms", title: `Điều khoản mới ${unique}`, body: "Phiên bản thay đổi thử nghiệm.", version: `v-next-${unique}`, owner: "Đơn vị thử nghiệm", effectiveAt: new Date().toISOString() });
  await request(`/policies/${newPolicy.id}/approve`, "policy-owner", "POST");
  const nextApplication = await request("/seller-applications", "seller", "POST", { sellerType: "individual", name: `Hồ sơ mới ${unique}` });
  await request("/seller-applications/"+nextApplication.id+"/evidence","seller","POST",{revision:nextApplication.revision,filename:"sample.pdf",content:"data:application/pdf;base64,JVBERi0xLjQK"});
  await seller.reload({ waitUntil: "networkidle" });
  const nextCard = seller.locator("article", { has: seller.getByRole("heading", { name: `Hồ sơ mới ${unique}` }) });
  await nextCard.getByRole("button", { name: "Gửi hồ sơ để duyệt" }).click();
  const updatedGate = seller.locator(".policy-gate");
  await updatedGate.getByRole("heading", { name: "Xem chính sách trước khi tiếp tục" }).waitFor();
  await updatedGate.getByText(`Điều khoản mới ${unique}`).first().waitFor();
  for (const details of await updatedGate.locator("details").all()) {
    await details.locator("summary").click();
    await details.locator(".policy-scroll").evaluate((element) => { element.scrollTop = element.scrollHeight; element.dispatchEvent(new Event("scroll", { bubbles: true })); });
  }
  const nextSubmit = seller.waitForResponse((response) => response.url().endsWith(`/seller-applications/${nextApplication.id}/submit`) && response.request().method() === "POST");
  await updatedGate.getByRole("button", { name: "Tiếp tục", exact: true }).click();
  assert.equal((await nextSubmit).ok(), true);
  assert.equal((await request("/policies/acceptances", "seller")).some((acceptance) => acceptance.policy_version_id === newPolicy.id), true);
  const draftCard = seller.locator("article", { has: seller.getByRole("heading", { name, exact: true }) }).filter({ has: seller.getByRole("button", { name: "Chỉnh sửa bản nháp" }) });
  const stopped = seller.waitForResponse((response) => response.url().endsWith(`/products/${draft.id}/availability`) && response.request().method() === "PATCH");
  await draftCard.getByRole("button", { name: "Ngừng bán" }).click();
  assert.equal((await stopped).ok(), true);
  assert.equal((await request("/products", "buyer")).some((product) => product.id === draft.id), false);
  const restarted = seller.waitForResponse((response) => response.url().endsWith(`/products/${draft.id}/availability`) && response.request().method() === "PATCH");
  await draftCard.getByRole("button", { name: "Mở bán lại" }).click();
  assert.equal((await restarted).ok(), true);
  await seller.locator("article", { has: seller.getByRole("heading", { name, exact: true }) }).getByRole("button", { name: "Chỉnh sửa bản nháp" }).click();
  const savedResponse = seller.waitForResponse((response) => response.url().includes(`/drafts/${draft.id}`) && response.request().method() === "PATCH");
  await seller.getByLabel("Tên sản phẩm", { exact: true }).fill(`${name} sửa`);
  assert.equal((await savedResponse).ok(), true);
  const resubmittedResponse = seller.waitForResponse((response) => response.url().includes(`/drafts/${draft.id}/submit`) && response.request().method() === "POST");
  await seller.getByRole("button", { name: "Gửi phiên bản đã lưu để duyệt" }).click();
  await seller.getByRole("button",{name:"Xác nhận gửi duyệt",exact:true}).click();
  assert.equal((await resubmittedResponse).ok(), true);
  await reviewer.reload({ waitUntil: "networkidle" });
  await reviewer.getByLabel("Lý do khi yêu cầu bổ sung hoặc từ chối").fill("Cần điều chỉnh");
  const rejectedResponse = reviewer.waitForResponse((response) => response.url().includes("/submissions/") && response.url().endsWith("/decision") && response.request().method() === "POST");
  await reviewer.locator("article", { has: reviewer.getByRole("heading", { name: `${name} sửa` }) }).getByRole("button", { name: "Từ chối sản phẩm" }).click();
  assert.equal((await rejectedResponse).ok(), true);
  assert.equal((await request("/products", "buyer")).find((p) => p.id === draft.id)?.name, name);

  const buyer = await signIn("Người mua thử nghiệm");
  await buyer.goto(base + "/help", { waitUntil: "networkidle" });
  await buyer.getByLabel("Tìm câu hỏi").fill(guideTitle);
  await buyer.getByText(guideTitle).click();
  assert.equal(await buyer.getByRole("link", { name: "https://example.com" }).getAttribute("href"), "https://example.com/");
  await request("/preferences/favorites", "buyer", "PUT", { id: "1", selected: false });
  await request("/preferences/follows", "buyer", "PUT", { id: "demo-seller", selected: false });
  await buyer.goto(base + "/product/1", { waitUntil: "networkidle" });
  const favorite = buyer.locator(".detail").getByRole("button", { name: "Yêu thích Túi xách đan họa tiết" });
  const favoriteSaved = buyer.waitForResponse((response) => response.url().endsWith("/preferences/favorites") && response.request().method() === "PUT");
  await favorite.click();
  assert.equal((await favoriteSaved).ok(), true);
  await buyer.reload({ waitUntil: "networkidle" });
  assert.equal(await buyer.locator(".detail").getByRole("button", { name: "Yêu thích Túi xách đan họa tiết" }).getAttribute("aria-pressed"), "true");
  await buyer.goto(base + `/store?shop=${encodeURIComponent(shopName)}`, { waitUntil: "networkidle" });
  await buyer.getByRole("heading", { name: shopName }).waitFor();
  await buyer.getByText("Giới thiệu gian hàng thử nghiệm").waitFor();
  const followSaved = buyer.waitForResponse((response) => response.url().endsWith("/preferences/follows") && response.request().method() === "PUT");
  await buyer.getByRole("button", { name: "Theo dõi", exact: true }).click();
  assert.equal((await followSaved).ok(), true);
  await buyer.reload({ waitUntil: "networkidle" });
  await buyer.getByRole("button", { name: "Đang theo dõi" }).waitFor();
  await buyer.goto(base + `/messages?shop=${encodeURIComponent(shopName)}&product=1`, { waitUntil: "networkidle" });
  const text = `Xin chào ${unique}`;
  await buyer.getByRole("textbox", { name: "Tin nhắn", exact: true }).fill(text);
  await buyer.getByRole("button", { name: "Gửi tin nhắn" }).click();
  await buyer.getByText(text).waitFor();
  await seller.goto(base + "/messages", { waitUntil: "networkidle" });
  await seller.getByText(text).waitFor();
  await seller.getByRole("textbox", { name: "Tin nhắn", exact: true }).fill(`Trả lời ${unique}`);
  await seller.getByRole("button", { name: "Gửi tin nhắn" }).click();
  await buyer.getByText(`Trả lời ${unique}`).waitFor({ timeout: 15000 });

  await buyer.goto(base + "/support", { waitUntil: "networkidle" });
  await buyer.getByLabel("Chủ đề").fill(`Hỗ trợ ${unique}`);
  await buyer.getByLabel("Nội dung").fill("Dữ liệu thử nghiệm");
  await buyer.getByLabel(/Tệp đính kèm/).setInputFiles({ name: "mau.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4\nTest") });
  await buyer.getByRole("button", { name: "Gửi yêu cầu" }).click();
  await buyer.getByRole("button", { name: "mau.pdf" }).waitFor();
  await reviewer.goto(base + "/support", { waitUntil: "networkidle" });
  await reviewer.getByRole("button", { name: new RegExp(`Hỗ trợ ${unique}`) }).click();
  const statusResponse = reviewer.waitForResponse((response) => response.url().includes("/tickets/") && response.request().method() === "PATCH");
  await reviewer.getByLabel("Trạng thái").selectOption("resolved");
  assert.equal((await statusResponse).ok(), true);
  assert.equal((await request("/tickets", "buyer")).find((t) => t.topic === `Hỗ trợ ${unique}`).status, "resolved");
  await reviewer.goto(base + "/review", { waitUntil: "networkidle" });
  await reviewer.getByLabel("Lý do khi yêu cầu bổ sung hoặc từ chối").fill("Kiểm tra thử nghiệm");
  const suspendResponse = reviewer.waitForResponse((response) => response.url().endsWith("/shops/demo-seller/status") && response.request().method() === "POST");
  await reviewer.getByRole("button", { name: "Tạm ngừng bán" }).click();
  assert.equal((await suspendResponse).ok(), true);
  assert.equal((await request("/products", "buyer")).some((p) => p.id === draft.id), false);
  await buyer.goto(base + "/product/1", { waitUntil: "networkidle" });
  await buyer.getByRole("heading", { name: "Chưa tìm thấy kết quả" }).waitFor();
  assert.ok((await request("/conversations", "buyer")).length > 0);
  console.log("Real PostgreSQL: applications/evidence, review/publication, draft edits, messaging, support and shop suspension passed.");
} finally {
  await request("/shops/demo-seller/status", "reviewer", "POST", { status: "active", reason: "Kết thúc thử nghiệm" }).catch(() => {});
  try {
    let profile = await request("/shops/profile", "seller");
    if (profile.pending) {
      await request("/shops/demo-seller/profile/decision", "reviewer", "POST", { revision:profile.pending_revision,action: "rejected", reason: "Kết thúc thử nghiệm" });
      profile = await request("/shops/profile", "seller");
    }
    if (profile.published.name !== "Nhà Mây" || profile.draft.name !== "Nhà Mây") {
      profile = await request("/shops/profile", "seller", "PATCH", { revision: profile.revision, data: { ...profile.draft, name: "Nhà Mây", introduction: "Gian hàng mẫu của enab." } });
      await request("/shops/profile/submit", "seller", "POST", { revision: profile.revision });
      await request("/shops/demo-seller/profile/decision", "reviewer", "POST", { revision:profile.revision,action: "approved" });
    }
  } catch (error) { console.error("Could not restore the sample shop:", error.message); }
  await browser.close();
}
