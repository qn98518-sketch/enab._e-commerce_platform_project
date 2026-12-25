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
    const sku = (
      await db.query(
        "SELECT id FROM enab.catalog WHERE shop_id=$1 ORDER BY id LIMIT 1",
        [shop.id],
      )
    ).rows[0];
    const baseline = Number(
      (await db.query("SELECT count(*) n FROM enab.catalog")).rows[0].n,
    );
    console.log(JSON.stringify({ completed: step, checks }));
    step = "library isolation/dedup";
    await library.mark(reviewer, sku.id, "favorite", true);
    await library.mark(reviewer, sku.id, "favorite", true);
    assert.equal(
      (await library.list(reviewer, "favorite")).filter(
        (r) => r.sku_id === sku.id,
      ).length,
      1,
    );
    await library.mark(reviewer, sku.id, "viewed", true);
    await library.mark(reviewer, sku.id, "viewed", true);
    assert.equal(
      (await library.list(reviewer, "viewed")).filter(
        (r) => r.sku_id === sku.id,
      ).length,
      1,
    );
    await library.follow(reviewer, shop.id, true);
    const follow = await library.follow(reviewer, shop.id, true);
    assert.equal(follow.followers, 1);
    await library.clear(reviewer);
    assert.equal((await library.list(reviewer, "viewed")).length, 0);
    checks += 5;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "private ticket retry and IDOR";
    const ticketInput = {
      requestKey: randomUUID(),
      topic: "WORKSPACE ROLLBACK",
      body: "Không lưu phiếu thật",
      attachment: {
        filename: "proof.pdf",
        content:
          "data:application/pdf;base64," +
          Buffer.from("%PDF-1.7\nROLLBACK").toString("base64"),
      },
    };
    const ticket = await support.create(reviewer, ticketInput);
    assert.equal((await support.create(reviewer, ticketInput)).id, ticket.id);
    await assert.rejects(
      support.create(reviewer, { ...ticketInput, body: "Khác nội dung" }),
      denied(409),
    );
    const attachments = await support.attachments(reviewer, ticket.id);
    assert.equal(attachments.length, 1);
    assert.equal(
      (await files.read(reviewer, attachments[0].id)).mime,
      "application/pdf",
    );
    await assert.rejects(content.list(reviewer), denied(403));
    checks += 5;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "application evidence binding/revisions/independent review";
    const appInput = {
      requestKey: randomUUID(),
      sellerType: "organization",
      name: "WORKSPACE ROLLBACK ONLY",
      registration: "WORKSPACE-" + randomUUID(),
      representative: "Đại diện rollback",
      scope: "sell",
      expires: "2099-01-01",
      contact: {
        fullName: "Liên hệ rollback",
        phone: "0900000000",
        email: "workspace@example.invalid",
        address: "Địa chỉ rollback",
      },
      business: {
        productTypes: "Sản phẩm rollback",
        categories: [
          (
            await db.query(
              "SELECT name FROM enab.category WHERE active=true ORDER BY id LIMIT 1",
            )
          ).rows[0].name,
        ],
        hasSoldBefore: false,
      },
    };
    let app = await apps.create(owner, appInput);
    assert.equal((await apps.create(owner, appInput)).id, app.id);
    await assert.rejects(
      apps.submit(owner, app.id, { revision: app.revision }),
      denied(409),
    );
    await apps.upload(owner, app.id, {
      revision: app.revision,
      purpose: "identity",
      filename: "identity.pdf",
      content: ticketInput.attachment.content,
    });
    await apps.upload(owner, app.id, {
      revision: app.revision,
      purpose: "authority",
      filename: "authority.pdf",
      content: ticketInput.attachment.content,
    });
    await apps.submit(owner, app.id, { revision: app.revision });
    app = (await apps.list(owner)).find((a) => a.id === app.id)!;
    await assert.rejects(
      apps.decide(owner, app.id, {
        revision: app.revision,
        action: "approved",
        reason: "Không tự duyệt",
      }),
      denied(403),
    );
    await apps.decide(reviewer, app.id, {
      revision: app.revision,
      action: "approved",
      reason: "ROLLBACK ONLY",
    });
    checks += 5;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "draft create retry / image isolation / optimistic conflict";
    const initial = productFields.parse({
      name: "WORKSPACE ROLLBACK",
      businessNeeds: ["gift", "event"],
      category: "",
      description: "Kiểm thử rollback",
      image: "",
      alt: "Ảnh kiểm thử",
      sku: "WORKSPACE-" + randomUUID(),
      price: 10000,
      stock: 2,
      madeToOrderCapacity: 0,
    });
    const draftInput = { requestKey: randomUUID(), data: initial };
    let draft = await products.create(owner, shop.id, draftInput);
    assert.deepEqual(draft.data.businessNeeds, ["gift", "event"]);
    assert.equal(
      (await products.create(owner, shop.id, draftInput)).id,
      draft.id,
    );
    await assert.rejects(
      products.save(reviewer, draft.id, {
        revision: draft.revision,
        step: 1,
        data: initial,
      }),
      denied(404),
    );
    const image = await sharp({
      create: { width: 8, height: 8, channels: 3, background: "#00594f" },
    })
      .png()
      .toBuffer();
    const img = await ctx.tx(owner, (c) =>
      files.insert(c, owner, "product_image", draft.id, {
        filename: "product.png",
        content: "data:image/png;base64," + image.toString("base64"),
      }),
    );
    await assert.rejects(files.read(reviewer, img.id), denied(404));
    const category = (
      await db.query(
        "SELECT name FROM enab.category WHERE active=true ORDER BY id LIMIT 1",
      )
    ).rows[0].name;
    const data = { ...initial, category, image: "image:" + img.id };
    draft = await products.save(owner, draft.id, {
      revision: draft.revision,
      step: 4,
      data,
    });
    await assert.rejects(
      products.save(owner, draft.id, {
        revision: draft.revision - 1,
        step: 2,
        data,
      }),
      denied(409),
    );
    await products.submit(owner, draft.id, { revision: draft.revision });
    let submission = (await products.submissions(reviewer, shop.id)).find(
      (s) => s.draft_id === draft.id,
    )!;
    assert.ok(submission);
    assert.equal((await files.read(reviewer, img.id)).mime, "image/webp");
    await assert.rejects(
      products.decide(owner, submission.id, {
        revision: submission.draft_revision,
        action: "approved",
        reason: "Không tự duyệt",
      }),
      denied(403),
    );
    await products.decide(reviewer, submission.id, {
      revision: submission.draft_revision,
      action: "approved",
      reason: "ROLLBACK ONLY",
    });
    await db.query(
      "UPDATE enab.product SET published_at=transaction_timestamp()-interval '1ms' WHERE id=$1",
      [draft.id],
    );
    assert.equal(
      Number((await db.query("SELECT count(*) n FROM enab.catalog")).rows[0].n),
      baseline + 1,
    );
    assert.equal((await files.media(img.id)).mime_type, "image/webp");
    checks += 8;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "new draft retains published version; atomic replacement";
    draft = (await products.list(owner, shop.id)).find(
      (d) => d.id === draft.id,
    )!;
    const publicNeeds = async () =>
      (
        await db.query(
          "SELECT draft_data->'businessNeeds' AS needs FROM enab.listing WHERE product_id=$1 AND status='approved' ORDER BY version DESC LIMIT 1",
          [draft.id],
        )
      ).rows[0].needs;
    assert.deepEqual(await publicNeeds(), ["gift", "event"]);
    const edited = {
      ...draft.data,
      name: "NEW PRIVATE DRAFT",
      businessNeeds: ["office"],
    };
    draft = await products.save(owner, draft.id, {
      revision: draft.revision,
      step: 1,
      data: edited,
    });
    assert.equal(
      (
        await db.query("SELECT title FROM enab.catalog WHERE product_id=$1", [
          draft.id,
        ])
      ).rows[0].title,
      initial.name,
    );
    assert.deepEqual(await publicNeeds(), ["gift", "event"]);
    await products.submit(owner, draft.id, { revision: draft.revision });
    submission = (await products.submissions(reviewer, shop.id)).find(
      (s) => s.draft_id === draft.id && s.status === "pending",
    )!;
    await products.decide(reviewer, submission.id, {
      revision: submission.draft_revision,
      action: "approved",
      reason: "ROLLBACK ONLY",
    });
    assert.equal(
      (
        await db.query("SELECT title FROM enab.catalog WHERE product_id=$1", [
          draft.id,
        ])
      ).rows.length,
      1,
    );
    assert.equal(
      (
        await db.query("SELECT title FROM enab.catalog WHERE product_id=$1", [
          draft.id,
        ])
      ).rows[0].title,
      edited.name,
    );
    assert.deepEqual(await publicNeeds(), ["office"]);
    checks += 7;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "shop preview/publish independence";
    let profile = await shops.profile(owner, shop.id);
    profile = await shops.save(owner, shop.id, {
      revision: profile.revision,
      data: {
        ...profile.draft,
        name: "PRIVATE SHOP ROLLBACK",
        contact: shopLimits.contact[0],
        shippingPolicy: shopLimits.shippingPolicy[0],
        returnPolicy: shopLimits.returnPolicy[0],
      },
    });
    assert.equal(
      (await db.query("SELECT name FROM enab.shop WHERE id=$1", [shop.id]))
        .rows[0].name,
      shop.name,
    );
    await shops.submit(owner, shop.id, { revision: profile.revision });
    await assert.rejects(
      shops.decide(owner, shop.id, {
        revision: profile.revision,
        action: "approved",
      }),
      denied(403),
    );
    await shops.decide(reviewer, shop.id, {
      revision: profile.revision,
      action: "approved",
    });
    assert.equal(
      (await db.query("SELECT name FROM enab.shop WHERE id=$1", [shop.id]))
        .rows[0].name,
      "PRIVATE SHOP ROLLBACK",
    );
    checks += 3;
    console.log(JSON.stringify({ completed: step, checks }));
    step = "baseline COD without sample policy gate";
    assert.equal((await content.publicPolicies()).length, 0);
    const quote = await commerce.preview(reviewer, {
      source: "buy_now",
      items: [{ skuId: sku.id, quantity: 1 }],
      recipient: {
        name: "ROLLBACK",
        phone: "0000000000",
        city: "Hà Nội",
        ward: "Phường kiểm thử",
        address: "KHÔNG GIAO HÀNG",
      },
      delivery: "standard",
      method: "cod",
      code: "",
    });
    const placed = await commerce.place(reviewer, {
      quoteId: quote.id,
      requestKey: randomUUID(),
    });
    assert.equal(placed.status, "placed");
    if (placed.status === "placed")
      assert.deepEqual(placed.orders[0].policies, []);
    checks += 3;
    const staffConfigured = (
      await db.query(
        "SELECT enab.has_permission($1,'support.manage') AND enab.has_permission($1,'content.moderate') ok",
        [owner],
      )
    ).rows[0].ok;
    if (staffConfigured) {
      console.log(JSON.stringify({ completed: step, checks }));
      step = "staff replies/status retry and content permissions";
      let state = await support.status(owner, ticket.id, {
        revision: ticket.revision,
        status: "in_progress",
      });
      assert.equal(state.status, "in_progress");
      const msg = {
        requestKey: randomUUID(),
        body: "Phản hồi hỗ trợ rollback",
      };
      const reply = await support.reply(owner, ticket.id, msg);
      assert.equal((await support.reply(owner, ticket.id, msg)).id, reply.id);
      state = await support.status(owner, ticket.id, {
        revision: state.revision,
        status: "resolved",
      });
      assert.equal(state.status, "resolved");
      await assert.rejects(
        support.status(reviewer, ticket.id, {
          revision: state.revision,
          status: "resolved",
        }),
        denied(403),
      );
      const sample = (await content.list(owner)).find((p) => p.sample);
      assert.ok(sample);
      await assert.rejects(content.publish(owner, sample.id), denied(409));
      const p = await content.create(owner, {
        key: "terms",
        title: "ROLLBACK OFFICIAL",
        body: "Chỉ có trong transaction rollback",
        owner: "Test rollback",
        effectiveAt: new Date(Date.now() - 60000).toISOString(),
      });
      await content.publish(owner, p.id);
      const policies = await content.publicPolicies();
      assert.equal(policies.length, 1);
      const q2 = await commerce.preview(reviewer, quote.input);
      assert.equal(q2.policies?.length, 1);
      await assert.rejects(
        commerce.place(reviewer, { quoteId: q2.id, requestKey: randomUUID() }),
        denied(409),
      );
      const done = await commerce.place(reviewer, {
        quoteId: q2.id,
        requestKey: randomUUID(),
        policyVersionIds: [p.id],
      });
      assert.equal(done.status, "placed");
      if (done.status === "placed")
        assert.equal(done.orders[0].policies?.[0].id, p.id);
      checks += 7;
    }
    console.log(
      JSON.stringify({
        passed: true,
        checks,
        staffConfigured,
        fixturesRolledBack: true,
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
    JSON.stringify({
      failed: true,
      step,
      status: e instanceof HttpException ? e.getStatus() : undefined,
      assertion: e instanceof assert.AssertionError ? e.message : undefined,
      error: e instanceof Error ? e.message : undefined,
    }),
  );
  process.exitCode = 1;
});
