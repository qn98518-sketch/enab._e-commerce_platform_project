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
import { SellerLogistics } from "../src/seller-tools/logistics";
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
        "SELECT id,name,workspace_revision FROM enab.shop WHERE owner_id=$1 AND status='closed' AND name='Gian hàng UAT — KHÔNG GIAO HÀNG' ORDER BY id LIMIT 1",
        [owner],
      )
    ).rows[0];

    assert.ok(
      shop,
      "Require existing closed UAT shop; never fall back to public shop",
    );
    await shops.changeStatus(reviewer, shop.id, {
      status: "active",
      revision: shop.workspace_revision,
      reason: "ROLLBACK ONLY; not published outside transaction",
    });
    const uatProduct = (
      await db.query(
        "SELECT id FROM enab.product WHERE shop_id=$1 ORDER BY id LIMIT 1",
        [shop.id],
      )
    ).rows[0];
    await products.stock(owner, uatProduct.id, { stock: 4 });
    const logistics = new SellerLogistics(ctx),
      fulfilment = new FulfilmentService(scoped);
    const sku = (
      await db.query(
        "SELECT k.id,k.stock,k.held FROM enab.sku k JOIN enab.catalog c ON c.id=k.id WHERE k.shop_id=$1 AND k.stock-k.held>=4 ORDER BY k.id LIMIT 1",
        [shop.id],
      )
    ).rows[0];
    assert.ok(sku);
    const proofBase = {
      reference: "ROLLBACK-" + randomUUID(),
      note: "ROLLBACK ONLY; no fulfilment or money",
      attachment: {
        filename: "proof.pdf",
        content:
          "data:application/pdf;base64," +
          Buffer.from("%PDF-1.7 ROLLBACK").toString("base64"),
      },
    };
    async function order() {
      const q = await commerce.preview(owner, {
        source: "buy_now",
        items: [{ skuId: sku.id, quantity: 2 }],
        recipient: {
          name: "ROLLBACK ONLY",
          phone: "0000000000",
          city: "Hà Nội",
          ward: "Phường kiểm thử",
          address: "KHÔNG GIAO HÀNG",
        },
        delivery: "standard",
        method: "cod",
        code: "",
      });
      const placed = await commerce.place(owner, {
        quoteId: q.id,
        requestKey: randomUUID(),
      });
      if (placed.status !== "placed") throw Error("Quote changed");
      const o = placed.orders[0];
      for (const [expectedStatus, target] of [
        ["pending", "confirmed"],
        ["confirmed", "processing"],
      ])
        await fulfilment.command(owner, o.id, {
          requestKey: randomUUID(),
          expectedStatus,
          target,
          reason: "ROLLBACK",
          carrier: "",
          tracking: "",
        });
      return o;
    }
    async function packed(o: { id: string }) {
      const line = (await logistics.list(owner, o.id)).lines[0];
      const pack = {
        requestKey: randomUUID(),
        carrier: "ROLLBACK carrier",
        tracking: randomUUID(),
        items: [{ itemId: line.id, quantity: 1 }],
      };
      const first = await logistics.pack(owner, o.id, pack);
      assert.equal((await logistics.pack(owner, o.id, pack)).id, first.id);
      await assert.rejects(
        logistics.pack(owner, o.id, { ...pack, tracking: "DIFFERENT" }),
        denied(409),
      );
      const handover = {
        ...proofBase,
        requestKey: randomUUID(),
        event: "handover",
        occurredAt: new Date().toISOString(),
      };
      await assert.rejects(
        logistics.submit(owner, o.id, handover),
        denied(409),
      );
      const second = await logistics.pack(owner, o.id, {
        ...pack,
        requestKey: randomUUID(),
        tracking: randomUUID(),
      });
      const hand = await logistics.submit(owner, o.id, {
        ...handover,
        occurredAt: new Date().toISOString(),
      });
      assert.ok(hand.id);
      assert.equal((await fulfilment.detail(owner, o.id)).status, "shipping");
      checks += 4;
      return [first.id, second.id];
    }
    async function event(
      orderId: string,
      shipmentId: string,
      event: string,
      restock = false,
      occurredAt = new Date().toISOString(),
    ) {
      const raw = {
        ...proofBase,
        requestKey: randomUUID(),
        shipmentId,
        event,
        restock,
        occurredAt,
      };
      const f = await logistics.submit(owner, orderId, raw);
      assert.equal((await logistics.submit(owner, orderId, raw)).id, f.id);
      await assert.rejects(
        logistics.decide(owner, f.id, {
          decision: "approved",
          reason: "Self blocked",
        }),
        denied(403),
      );
      await logistics.decide(reviewer, f.id, {
        decision: "approved",
        reason: "ROLLBACK independent check",
      });
      await logistics.decide(reviewer, f.id, {
        decision: "approved",
        reason: "ROLLBACK independent check",
      });
      checks += 3;
      return f;
    }
    step = "multi-parcel packing/delivery/COD";
    const happy = await order(),
      parcels = await packed(happy);
    await event(happy.id, parcels[0], "delivered");
    assert.equal((await fulfilment.detail(owner, happy.id)).status, "shipping");
    await event(happy.id, parcels[1], "delivered");
    assert.equal(
      (await fulfilment.detail(owner, happy.id)).status,
      "delivered",
    );
    const cod = await fulfilment.submit(owner, happy.id, {
      requestKey: randomUUID(),
      kind: "cod_receipt",
      amount: happy.total,
      reference: "COD-ROLLBACK",
      occurredAt: new Date().toISOString(),
      note: "ROLLBACK only no money",
      fileName: "proof.pdf",
      mimeType: "application/pdf",
      base64: Buffer.from("%PDF-1.7 ROLLBACK").toString("base64"),
    });
    await fulfilment.decide(reviewer, cod.id, {
      decision: "approved",
      reason: "ROLLBACK independent check",
    });
    assert.equal(
      (await fulfilment.detail(owner, happy.id)).status,
      "completed",
    );
    checks += 3;
    step = "failed/redelivery/late-event/returned/restock";
    const before = (
      await db.query("SELECT stock FROM enab.sku WHERE id=$1", [sku.id])
    ).rows[0].stock;
    const failed = await order(),
      returns = await packed(failed),
      early = new Date().toISOString();
    await event(failed.id, returns[0], "failed");
    await event(failed.id, returns[0], "shipping");
    await event(failed.id, returns[0], "failed", false, early);
    assert.equal(
      (await logistics.list(owner, failed.id)).parcels.find(
        (p) => p.id === returns[0],
      )?.status,
      "shipping",
    );
    await event(failed.id, returns[0], "delivered");
    await event(failed.id, returns[1], "failed");
    await event(failed.id, returns[0], "returned", true);
    await event(failed.id, returns[1], "returned", true);
    assert.equal(
      (await fulfilment.detail(owner, failed.id)).status,
      "cancelled",
    );
    assert.equal(
      (await db.query("SELECT stock FROM enab.sku WHERE id=$1", [sku.id]))
        .rows[0].stock,
      before,
    );
    checks += 3;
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
