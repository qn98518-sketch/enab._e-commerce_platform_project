import "reflect-metadata";
import { readFileSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { newDb } from "pg-mem";
import type { Request } from "express";
import { SellersController } from "../src/seller/sellers.controller";
import { ProductsController } from "../src/catalog/products.controller";
import { SupportController } from "../src/support/support.controller";
import { NotificationsController } from "../src/support/notifications.controller";
import type { Database } from "../src/database/database";

process.env.NODE_ENV = "development";
process.env.ENAB_DEMO_MODE = "1";
process.env.ENAB_DEMO_EVIDENCE_KEY = Buffer.alloc(32, 7).toString("base64");
const request = (role: string) => ({ header: (name: string) => name === "x-demo-role" ? role : undefined }) as Request;
const seller = request("seller"), buyer = request("buyer"), reviewer = request("reviewer");

function setup() {
  const memory = newDb();
  memory.public.none(readFileSync("migrations/0001_initial.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0002_seller_evidence.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0003_shop_authority.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0004_shop_profiles.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0005_support_events.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0006_demo_payout.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0007_preferences.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0008_help_articles.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0009_support_context.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0010_categories_origin.sql", "utf8"));
  memory.public.none(readFileSync("migrations/0013_registration.sql","utf8"));
  memory.public.none("ALTER TABLE product_drafts ADD COLUMN editor_step integer NOT NULL DEFAULT 1");
  const { Pool } = memory.adapters.createPg();
  const database = { pool: new Pool() } as unknown as Database;
  return { database, sellers: new SellersController(database), products: new ProductsController(database), support: new SupportController(database), notifications: new NotificationsController(database) };
}

test("application review keeps a reason and permits an appeal", async () => {
  const { sellers } = setup();
  const application = await sellers.create(seller, { sellerType: "individual", name: "Người bán mẫu" });
  await assert.rejects(() => sellers.decide(seller, application.id, { action: "approved" }));
  await assert.rejects(()=>sellers.submit(seller,application.id,{revision:application.revision}));
  await sellers.uploadEvidence(seller,application.id,{revision:application.revision,filename:"demo.pdf",content:"data:application/pdf;base64,JVBERi0xLjQK"});
  const pending=await sellers.submit(seller, application.id, { revision: application.revision });
  const rejected = await sellers.decide(reviewer, application.id, { revision:pending.revision,action: "rejected", reason: "Cần bổ sung" });
  assert.equal(rejected.status, "rejected");
  assert.equal(rejected.decision_reason, "Cần bổ sung");
  const appealed = await sellers.appeal(seller, application.id, { revision:rejected.revision,reason: "Xin xem lại" });
  assert.equal(appealed.status, "appealed");
});

test("draft saves reject stale edits and submissions require valid product data", async () => {
  const { products, database } = setup();
  const data = { name: "Túi mẫu", category: "Thủ công", description: "Mô tả", image: "/tote.jpg", alt: "Túi", sku: "BAG-1", price: 1000, stock: 1, madeToOrderCapacity: 0 };
  const draft = await products.createDraft(seller, data);
  const updated = await products.saveDraft(seller, draft.id, { revision: draft.revision, data });
  await assert.rejects(() => products.saveDraft(seller, draft.id, { revision: draft.revision, data }));
  const pending = await products.submit(seller, draft.id, { revision: updated.revision });
  assert.equal(pending.status, "pending");
  assert.equal((await products.publicProducts()).length, 0);
  await database.pool.query("UPDATE category_rules SET origin_evidence_required=true");
  const retry = await products.submit(seller, draft.id, { revision: updated.revision });
  assert.equal(retry.id, pending.id);
});

test("buyer-shop message retries do not duplicate messages or notifications", async () => {
  const { support, notifications } = setup();
  const first = await support.open(buyer, { shopId: "demo-seller" });
  const second = await support.open(buyer, { shopId: "demo-seller" });
  assert.equal(first.id, second.id);
  const message = { id: randomUUID(), body: "Chào bạn" };
  await support.send(buyer, first.id, message);
  await support.send(buyer, first.id, message);
  assert.equal((await support.messages(seller, first.id)).length, 1);
  const notices = await notifications.list(seller);
  assert.equal(notices.length, 1);
  const read = await notifications.read(seller, notices[0].id);
  const readAgain = await notifications.read(seller, notices[0].id);
  assert.equal(String(read.read_at), String(readAgain.read_at));
  await assert.rejects(() => notifications.read(buyer, notices[0].id));
  await assert.rejects(() => support.messages(reviewer, first.id));
});

test("a customer reply reopens a resolved support ticket", async () => {
  const { support } = setup();
  const ticket = await support.createTicket(buyer, { topic: "Đơn hàng", body: "Xin hỗ trợ" });
  await support.updateTicket(reviewer, ticket.id, { status: "resolved" });
  await support.reply(buyer, ticket.id, { body: "Tôi cần hỗ trợ thêm" });
  assert.equal((await support.tickets(buyer))[0].status, "received");
  await assert.rejects(() => support.ticketMessages(seller, ticket.id));
});

test("draft support context belongs to the seller and grants no draft access", async () => {
  const { support, products } = setup();
  const draft = await products.createDraft(seller, {});
  const context = { type: "draft", id: draft.id, step: "Thông tin" };
  const ticket = await support.createTicket(seller, { topic: "Bản nháp", body: "Cần giúp", context });
  assert.equal(ticket.context.id, draft.id);
  await assert.rejects(() => support.createTicket(buyer, { topic: "Bản nháp", body: "Cần giúp", context }));
  await assert.rejects(() => products.drafts(reviewer));
});

test("sample food rules require attributes and draft-owned origin evidence", async () => {
  const { products } = setup();
  const data = { name: "Món mẫu", category: "Thực phẩm", description: "Giả lập", image: "/tote.jpg", alt: "Món mẫu", sku: "FOOD-1", price: 1000, stock: 2, madeToOrderCapacity: 0, attributes: {}, originEvidenceIds: [] };
  const draft = await products.createDraft(seller, data);
  await assert.rejects(() => products.submit(seller, draft.id, { revision: draft.revision }), /Missing category attribute/);
  const withIngredient = await products.saveDraft(seller, draft.id, { revision: draft.revision, data: { ...data, attributes: { ingredients: "Hạt mẫu" } } });
  await assert.rejects(() => products.submit(seller, draft.id, { revision: withIngredient.revision }), /Origin evidence is required/);
  const invalid = await products.saveDraft(seller, draft.id, { revision: withIngredient.revision, data: { ...data, attributes: { ingredients: "Hạt mẫu" }, originEvidenceIds: [randomUUID()] } });
  await assert.rejects(() => products.submit(seller, draft.id, { revision: invalid.revision }), /Origin evidence not found/);
  const proof = await products.uploadOrigin(seller, draft.id, { filename: "sample.pdf", content: `data:application/pdf;base64,${Buffer.from("%PDF-1.4\nExample").toString("base64")}` });
  const ready = await products.saveDraft(seller, draft.id, { revision: invalid.revision, data: { ...data, attributes: { ingredients: "Hạt mẫu" }, originEvidenceIds: [proof.id] } });
  const submission = await products.submit(seller, draft.id, { revision: ready.revision });
  assert.deepEqual(submission.snapshot.originEvidenceIds, [proof.id]);
});
