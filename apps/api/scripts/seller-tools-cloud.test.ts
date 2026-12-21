// Hosted enab_app integration; all business fixtures ALWAYS roll back.
import "reflect-metadata";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import type { Pool } from "pg";
import sharp from "sharp";
import { HttpException } from "@nestjs/common";
import { createPool } from "../src/database";
import { WorkspaceContext } from "../src/workspace/context";
import { WorkspaceFiles } from "../src/workspace/files";
import { WorkspaceApplications } from "../src/workspace/applications";
import { WorkspaceProducts } from "../src/workspace/products";
import { WorkspaceShops, shopLimits } from "../src/workspace/shops";
import { WorkspaceSupport } from "../src/workspace/support";
import { WorkspaceContent } from "../src/workspace/content";
import { LibraryService } from "../src/workspace/library";
import { CommerceService } from "../src/commerce";
import { SellerDelegations } from "../src/seller-tools/delegations";
import { FulfilmentService } from "../src/fulfilment";
import { SellerFinance } from "../src/seller-tools/finance";
import { createCipheriv, randomBytes } from "node:crypto";
import { SellerGrowth } from "../src/seller-tools/growth";
import { productFields } from "@enab/shared/workspace";
let step = "connect",
  checks = 0;
const denied = (status: number) => (e: unknown) =>
  e instanceof HttpException && e.getStatus() === status;
async function main() {
  const pool = createPool(),
    db = await pool.connect();
  try {
    await db.query("BEGIN ISOLATION LEVEL SERIALIZABLE");
    await db.query("SET LOCAL statement_timeout='20s'");
    const adapter = {
      query: async (sql: string, args?: unknown[]) => {
        if (sql.startsWith("BEGIN"))
          return db.query("SAVEPOINT workspace_request");
        if (sql === "COMMIT")
          return db.query("RELEASE SAVEPOINT workspace_request");
        if (sql === "ROLLBACK") {
          await db.query("ROLLBACK TO SAVEPOINT workspace_request");
          return db.query("RELEASE SAVEPOINT workspace_request");
        }
        try {
          return await db.query(sql, args);
        } catch (e) {
          console.error(
            JSON.stringify({
              step,
              code: (e as any).code,
              message: (e as Error).message,
            }),
          );
          throw e;
        }
      },
      release() {},
    };
    const scoped = {
      query: adapter.query,
      connect: async () => adapter,
    } as unknown as Pool;
    const ctx = new WorkspaceContext(scoped),
      files = new WorkspaceFiles(ctx),
      apps = new WorkspaceApplications(ctx),
      products = new WorkspaceProducts(ctx),
      shops = new WorkspaceShops(ctx),
      support = new WorkspaceSupport(ctx),
      content = new WorkspaceContent(ctx),
      library = new LibraryService(ctx),
      commerce = new CommerceService(scoped);
    const accounts = (
      await db.query(
        "SELECT id,email FROM enab.account WHERE lower(email)=ANY($1::text[]) AND status='active'",
        [["qn98518@gmail.com", "quannmth03121@fpt.edu.vn"]],
      )
    ).rows;
    const owner = accounts.find((a) => a.email === "qn98518@gmail.com")!.id,
      reviewer = accounts.find(
        (a) => a.email === "quannmth03121@fpt.edu.vn",
      )!.id;
    assert.ok(owner && reviewer);
    const shop = (
      await db.query(
        "SELECT id,name FROM enab.shop WHERE owner_id=$1 AND status='active' ORDER BY id LIMIT 1",
        [owner],
      )
    ).rows[0];

    const grants = new SellerDelegations(ctx),
      growth = new SellerGrowth(ctx);
    step = "draft scope/retry";
    const data = productFields.parse({
      name: "CUONG ROLLBACK",
      category: "",
      description: "Không lưu dữ liệu thử",
      image: "",
      alt: "",
      sku: "CUONG-" + randomUUID().slice(0, 8),
      price: 10000,
      stock: 2,
      madeToOrderCapacity: 0,
    });
    const draft = await products.create(owner, shop.id, {
      requestKey: randomUUID(),
      data,
    });
    const invitation = {
      requestKey: randomUUID(),
      draftId: draft.id,
      email: "quannmth03121@fpt.edu.vn",
      permission: "view",
      days: 1,
    };
    const v = await grants.invite(owner, invitation);
    assert.equal((await grants.invite(owner, invitation)).id, v.id);
    await assert.rejects(
      grants.invite(owner, { ...invitation, days: 7 }),
      denied(409),
    );
    await assert.rejects(grants.accept(owner, v.id), denied(404));
    const accepted = await grants.accept(reviewer, v.id);
    assert.equal(
      Date.parse(accepted.expiresAt) - Date.parse(accepted.acceptedAt!),
      86400000,
    );
    assert.equal(
      (await grants.accept(reviewer, v.id)).expiresAt,
      accepted.expiresAt,
    );
    const read = await grants.read(reviewer, v.id);
    assert.equal(read.draft.data.name, data.name);
    assert.ok(!("originEvidenceIds" in read.draft.data));
    await assert.rejects(
      grants.save(reviewer, v.id, {
        revision: draft.revision,
        data: read.draft.data,
      }),
      denied(403),
    );
    await grants.revoke(owner, v.id, { reason: "ROLLBACK" });
    await assert.rejects(grants.read(reviewer, v.id), denied(403));
    checks += 8;
    step = "edit/live revocation/version";
    const edit = await grants.invite(owner, {
      ...invitation,
      requestKey: randomUUID(),
      permission: "edit",
      days: 7,
    });
    await grants.accept(reviewer, edit.id);
    const editRead = await grants.read(reviewer, edit.id),
      changed = { ...editRead.draft.data, name: "HELPER ROLLBACK" };
    step = "edit-save";
    const saved = await grants.save(reviewer, edit.id, {
      revision: draft.revision,
      data: changed,
    });
    assert.equal(saved.revision, draft.revision + 1);
    await assert.rejects(
      grants.save(reviewer, edit.id, {
        revision: draft.revision,
        data: changed,
      }),
      denied(409),
    );
    await assert.rejects(
      products.save(reviewer, draft.id, {
        revision: saved.revision,
        step: 1,
        data: changed,
      }),
      denied(404),
    );
    await assert.rejects(
      products.submit(owner, draft.id, { revision: saved.revision }),
      denied(409),
    );
    await grants.review(owner, draft.id, { revision: saved.revision });
    const fresh = (await products.list(owner, shop.id)).find(
      (r) => r.id === draft.id,
    );
    assert.equal(fresh.assistance_pending, false);
    await grants.revoke(owner, edit.id, { reason: "ROLLBACK" });
    await assert.rejects(
      grants.save(reviewer, edit.id, {
        revision: fresh.revision,
        data: changed,
      }),
      denied(403),
    );
    const events = await grants.history(owner, edit.id);
    assert.ok(
      events.some(
        (e) =>
          e.actor_id === reviewer && e.kind === "workspace.delegation.saved",
      ),
    );
    checks += 7;
    step = "growth isolation/retry";
    const expense = {
      requestKey: randomUUID(),
      amount: 1000,
      incurredOn: "2026-12-19",
      note: "ROLLBACK",
    };
    const ex = await growth.expense(owner, shop.id, expense);
    assert.equal((await growth.expense(owner, shop.id, expense)).id, ex.id);
    await assert.rejects(
      growth.expense(owner, shop.id, { ...expense, amount: 2000 }),
      denied(409),
    );
    await assert.rejects(
      growth.expenses(reviewer, { shopId: shop.id }),
      denied(403),
    );
    await growth.expense(
      owner,
      shop.id,
      {
        amount: 2000,
        incurredOn: "2026-12-19",
        note: "Đã sửa",
        revision: ex.revision,
      },
      ex.id,
    );
    const stats = await growth.analytics(owner, { shopId: shop.id });
    assert.equal(stats.currency, "VND");
    const tpl = {
      requestKey: randomUUID(),
      title: "Hướng dẫn",
      body: "Nội dung ROLLBACK",
    };
    assert.deepEqual(
      await growth.template(owner, shop.id, tpl),
      await growth.template(owner, shop.id, tpl),
    );
    await growth.preference(owner, { simple: true });
    assert.equal((await growth.preference(owner)).simple, true);
    checks += 6;
    step = "voucher runtime";
    const sku = (
      await db.query("SELECT id FROM enab.catalog WHERE shop_id=$1 LIMIT 1", [
        shop.id,
      ])
    ).rows[0];
    const promo = {
      requestKey: randomUUID(),
      code: "CUONG-" + randomUUID().slice(0, 8).toUpperCase(),
      title: "ROLLBACK",
      startsAt: new Date(Date.now() - 60000).toISOString(),
      endsAt: new Date(Date.now() + 86400000).toISOString(),
      percent: 10,
      minimum: 0,
      cap: 30000,
      budget: 300000,
      maxUses: 10,
      perUser: 1,
      skus: [sku.id],
      funding: "seller",
    };
    const pv = await growth.promotion(owner, shop.id, promo);
    assert.equal((await growth.promotion(owner, shop.id, promo)).id, pv.id);
    await assert.rejects(
      growth.promotion(owner, shop.id, { ...promo, percent: 20 }),
      denied(409),
    );
    const enabled = await growth.switchPromotion(owner, shop.id, pv.id, {
      revision: pv.revision,
      enabled: true,
    });
    assert.equal(enabled.enabled, true);
    const paused = await growth.switchPromotion(owner, shop.id, pv.id, {
      revision: enabled.revision,
      enabled: false,
    });
    assert.equal(paused.enabled, false);
    await growth.reviews(owner, { shopId: shop.id });
    checks += 5;

    step = "new read projections / support attachment";
    assert.ok((await growth.skus(owner, shop.id)).length > 0);
    await new FulfilmentService(scoped).list(owner, {
      shopId: shop.id,
      days: 0,
    });
    const help = await support.create(reviewer, {
      requestKey: randomUUID(),
      topic: "CUONG ROLLBACK",
      body: "Private evidence ROLLBACK",
      attachment: {
        filename: "proof.pdf",
        content:
          "data:application/pdf;base64," +
          Buffer.from("%PDF-1.7 ROLLBACK").toString("base64"),
      },
    });
    const helpFiles = await support.attachments(reviewer, help.id);
    assert.equal(
      (await files.read(owner, helpFiles[0].id)).mime,
      "application/pdf",
    );
    checks += 3;
    step = "manual finance evidence/independence";
    const finance = new SellerFinance(ctx);
    await finance.options(owner, { shopId: shop.id });
    assert.equal((await finance.shops(reviewer)).review, true);
    await assert.rejects(
      finance.overview(reviewer, { shopId: shop.id }),
      denied(403),
    );
    await finance.overview(reviewer, { shopId: shop.id, review: "1" });
    const periodId = randomUUID(),
      today = new Date().toISOString().slice(0, 10),
      yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    await finance.open(owner, shop.id, {
      requestKey: periodId,
      from: yesterday,
      to: today,
    });
    const accountNumber = "123456789",
      key = Buffer.from(process.env.PAYOUT_DATA_KEY!, "base64"),
      iv = randomBytes(12),
      cipher = createCipheriv("aes-256-gcm", key, iv),
      ciphertext = Buffer.concat([
        cipher.update(accountNumber),
        cipher.final(),
      ]);
    const destination = (
      await db.query(
        "INSERT INTO enab.payout_account(shop_id,recipient_ref,masked_label) VALUES($1,$2,$3) RETURNING id",
        [
          shop.id,
          "enc:v1:" +
            Buffer.concat([iv, cipher.getAuthTag(), ciphertext]).toString(
              "base64",
            ),
          "ROLLBACK ****6789",
        ],
      )
    ).rows[0];
    const common = {
      requestKey: randomUUID(),
      reference: "ROLLBACK-" + randomUUID(),
      note: "ROLLBACK ONLY no actual money",
      occurredAt: new Date().toISOString(),
      attachment: {
        filename: "proof.pdf",
        content:
          "data:application/pdf;base64," +
          Buffer.from("%PDF-1.7 ROLLBACK").toString("base64"),
      },
    };
    const proofInput = {
      ...common,
      kind: "destination",
      destinationId: destination.id,
      amount: 0,
    };
    const destProof = await finance.submit(owner, shop.id, proofInput);
    assert.equal(
      (await finance.submit(owner, shop.id, proofInput)).id,
      destProof.id,
    );
    const decision = {
      decision: "approved",
      reason: "Independent ROLLBACK evidence check",
    };
    await assert.rejects(
      finance.decide(owner, destProof.id, {
        ...decision,
        observedAccount: accountNumber,
      }),
      denied(403),
    );
    await assert.rejects(
      finance.decide(reviewer, destProof.id, {
        ...decision,
        observedAccount: "000000000",
      }),
      denied(400),
    );
    await finance.decide(reviewer, destProof.id, {
      ...decision,
      observedAccount: accountNumber,
    });
    await finance.decide(reviewer, destProof.id, {
      ...decision,
      observedAccount: accountNumber,
    });
    checks += 6;
    step = "manual ledger/payout retry";
    const order = (
      await db.query(
        "SELECT id FROM enab.sales_order WHERE shop_id=$1 LIMIT 1",
        [shop.id],
      )
    ).rows[0];
    const fee = await finance.submit(owner, shop.id, {
      ...common,
      requestKey: randomUUID(),
      kind: "entry",
      settlementId: periodId,
      orderId: order.id,
      entryKind: "fee",
      amount: -1000,
    });
    await finance.decide(reviewer, fee.id, decision);
    const original = (
      await db.query(
        "SELECT id FROM enab.ledger_entry WHERE settlement_id=$1",
        [periodId],
      )
    ).rows[0];
    const adjustment = await finance.submit(owner, shop.id, {
      ...common,
      requestKey: randomUUID(),
      reference: "ADJUST-" + randomUUID(),
      kind: "entry",
      settlementId: periodId,
      orderId: order.id,
      entryKind: "adjustment",
      sourceEntryId: original.id,
      amount: 2000,
    });
    await finance.decide(reviewer, adjustment.id, decision);
    const close = await finance.submit(owner, shop.id, {
      ...common,
      requestKey: randomUUID(),
      reference: "CLOSE-" + randomUUID(),
      kind: "settlement",
      settlementId: periodId,
      amount: 1000,
    });
    await finance.decide(reviewer, close.id, decision);
    const payoutReq = {
      requestKey: randomUUID(),
      settlementId: periodId,
      destinationId: destination.id,
    };
    const pay = await finance.payout(owner, shop.id, payoutReq);
    assert.equal(
      (
        await finance.payout(owner, shop.id, {
          ...payoutReq,
          requestKey: randomUUID(),
        })
      ).id,
      pay.id,
    );
    const paidProof = await finance.submit(owner, shop.id, {
      ...common,
      requestKey: randomUUID(),
      reference: "PAID-" + randomUUID(),
      occurredAt: new Date().toISOString(),
      kind: "payout",
      settlementId: periodId,
      payoutId: pay.id,
      amount: 1000,
    });
    await finance.decide(reviewer, paidProof.id, decision);
    await finance.decide(reviewer, paidProof.id, decision);
    assert.equal(
      (await db.query("SELECT status FROM enab.payout WHERE id=$1", [pay.id]))
        .rows[0].status,
      "succeeded",
    );
    assert.equal(
      (
        await db.query("SELECT status FROM enab.settlement WHERE id=$1", [
          periodId,
        ])
      ).rows[0].status,
      "paid",
    );
    const visible = await finance.overview(owner, { shopId: shop.id });
    assert.ok(!JSON.stringify(visible).includes(accountNumber));
    assert.equal(
      (await finance.detail(owner, periodId, { shopId: shop.id })).entries
        .length,
      2,
    );
    checks += 6;
    console.log(
      JSON.stringify({
        ok: true,
        checks,
        fixtures: "ROLLBACK",
        role: "enab_app",
      }),
    );
  } finally {
    await db.query("ROLLBACK").catch(() => {});
    db.release();
    await pool.end();
  }
}
main().catch((e) => {
  console.error(
    JSON.stringify({ step, message: e.message, status: e.getStatus?.() }),
  );
  process.exitCode = 1;
});
