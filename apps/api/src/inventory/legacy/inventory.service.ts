import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { createHash, randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { AuthRequest } from "../../auth/auth.guard";
import { one, rows, store, requireState } from "../../common/commerce";
import { Database } from "../../database/database";
import { record, Tx } from "../../seller/audit";
import type { Reservation } from "./inventory.controller";

type Order = {
  id: string;
  status: string;
  store_id: string;
  reservation_hash: string;
};
type Line = { sku_id: string; quantity: number; unit_price: string };

@Injectable()
export class InventoryService {
  constructor(@Inject(Database) private readonly database: Database) {}

  // Serialize logout against protected inventory requests. Recheck expiry
  // after waiting for locks, so a blocked request cannot outlive its session.
  private async verify(tx: Tx, req: AuthRequest) {
    const valid = await rows(
      tx,
      sql`select 1 from local_sessions where digest=${req.actor.digest}
      and user_id=${req.actor.userId} and revoked_at is null and expires_at>clock_timestamp() for share`,
    );
    if (!valid.length) throw new UnauthorizedException();
  }

  stock(req: AuthRequest, id: string) {
    return this.database.db.transaction(async (tx) => {
      await this.verify(tx, req);
      const storeId = await store(tx, req);
      return one(
        tx,
        sql`select id,stock from skus where id=${id} and store_id=${storeId}`,
      );
    });
  }

  private async summary(tx: Tx, order: Order) {
    const lines = await rows<Line>(
      tx,
      sql`select sku_id,quantity,unit_price from order_lines where order_id=${order.id} order by sku_id`,
    );
    const total = lines.reduce(
      (sum, l) => sum + l.quantity * Number(l.unit_price),
      0,
    );
    requireState(lines.length > 0 && Number.isSafeInteger(total));
    return {
      id: order.id,
      status: order.status,
      total,
      lines: lines.map((l) => ({
        skuId: l.sku_id,
        quantity: l.quantity,
        unitPrice: Number(l.unit_price),
      })),
    };
  }

  reserve(req: AuthRequest, key: string, body: Reservation) {
    const buyer = req.actor.userId;
    const lines = [...body.lines].sort((a, b) =>
      a.skuId.localeCompare(b.skuId),
    );
    const hash = createHash("sha256")
      .update(JSON.stringify({ ...body, lines }))
      .digest("hex");
    return this.database.db.transaction(async (tx) => {
      await this.verify(tx, req);
      // One retry key per buyer. The unique constraint is the final backstop.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${buyer + ":" + key},0))`,
      );
      const [prior] = await rows<Order>(
        tx,
        sql`select id,status,reservation_hash from seller_orders where buyer_id=${buyer} and reservation_key=${key} for update`,
      );
      if (prior) {
        requireState(prior.reservation_hash === hash);
        await this.verify(tx, req);
        return this.summary(tx, prior);
      }
      const id = randomUUID();
      const order = await one<Order>(
        tx,
        sql`insert into seller_orders
        (id,store_id,buyer_id,reference,recipient,delivery_address,due_at,payment_status,captured,reservation_key,reservation_hash)
        select ${id},id,${buyer},${"EN-" + id},${body.recipient},${body.deliveryAddress},now()+interval '1 day','unpaid',0,${key},${hash}
        from stores where id=${body.storeId} and sales_enabled returning id,status`,
      );
      for (const line of lines) {
        const sku = await one<{
          stock: number;
          unit_price: string | null;
          sale_enabled: boolean;
        }>(
          tx,
          sql`select stock,unit_price,sale_enabled from skus
          where store_id=${body.storeId} and id=${line.skuId} for update`,
        );
        requireState(
          sku.sale_enabled &&
            sku.unit_price !== null &&
            sku.stock >= line.quantity,
        );
        await tx.execute(
          sql`update skus set stock=stock-${line.quantity} where id=${line.skuId}`,
        );
        await tx.execute(sql`insert into order_lines(id,store_id,order_id,sku_id,quantity,unit_price)
          values(${randomUUID()},${body.storeId},${id},${line.skuId},${line.quantity},${sku.unit_price})`);
      }
      await this.verify(tx, req);
      // A shop may have been suspended while this transaction waited for stock.
      await one(
        tx,
        sql`select id from stores where id=${body.storeId} and sales_enabled`,
      );
      await record(tx, req, "order", id, "inventory.reserved");
      return this.summary(tx, order);
    });
  }

  order(req: AuthRequest, id: string, cancel: boolean) {
    return this.database.db.transaction(async (tx) => {
      await this.verify(tx, req);
      const order = await one<Order>(
        tx,
        sql`select id,status,store_id,payment_status,captured from seller_orders
        where id=${id} and buyer_id=${req.actor.userId} and reservation_key is not null for update`,
      );
      const summary = await this.summary(tx, order);
      if (cancel && order.status !== "cancelled") {
        requireState(order.status === "pending");
        const changed = await rows(
          tx,
          sql`update seller_orders set status='cancelled',cancellation_reason='Buyer cancelled'
          where id=${id} and payment_status='unpaid' and captured=0 returning id`,
        );
        requireState(changed.length === 1);
        for (const line of summary.lines)
          await tx.execute(
            sql`update skus set stock=stock+${line.quantity} where id=${line.skuId} and store_id=${order.store_id}`,
          );
        await record(tx, req, "order", order.id, "inventory.released");
        summary.status = "cancelled";
      }
      await this.verify(tx, req);
      return summary;
    });
  }
}
