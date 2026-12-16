import { ConflictException, ForbiddenException } from "@nestjs/common";
import { Pool } from "pg";
import { z } from "zod";
import { VerifiedIdentity, withActor } from "../database/phase1/transaction";

const money = z.number().int().nonnegative();
const label = z.string().trim().min(1).max(160);
const quote = z
  .strictObject({
    shop_id: z.uuid(),
    source: z.enum(["buy_now", "personal", "shared"]),
    cart_id: z.uuid().optional(),
    revision: z.number().int().nonnegative().optional(),
    items: z
      .array(
        z.strictObject({
          sku_id: z.uuid().toLowerCase(),
          qty: z.number().int().positive(),
          price: money,
        }),
      )
      .min(1),
    discount: money,
    shipping: money,
    total: money,
    extra_fees: money.optional(),
    delivery: label,
    method: label,
    recipient: z.strictObject({
      name: label,
      phone: z.string().trim().min(1).max(24),
      city: label,
      address: z.string().trim().min(1).max(500),
    }),
    code: label.optional(),
    policy_id: z.uuid().optional(),
    note: z.string().max(1000).optional(),
  })
  .superRefine((value, ctx) => {
    const cart = value.source !== "buy_now";
    const subtotal = value.items.reduce(
      (acc, item) => acc + BigInt(item.price) * BigInt(item.qty),
      0n,
    );
    if (
      cart !== (value.cart_id !== undefined) ||
      cart !== (value.revision !== undefined) ||
      new Set(value.items.map((i) => i.sku_id)).size !== value.items.length ||
      subtotal -
        BigInt(value.discount) +
        BigInt(value.shipping) +
        BigInt(value.extra_fees ?? 0) !==
        BigInt(value.total)
    )
      ctx.addIssue({ code: "custom", message: "Inconsistent confirmed quote" });
  });

// Internal API only. The quote must be priced by a trusted service and confirmed
// by the buyer. A browser body is never a source for prices or delivery fees.
export class Phase1Inventory {
  constructor(private readonly pool: Pool) {}

  stock(identity: VerifiedIdentity, skuId: string) {
    return withActor(this.pool, identity, async (db, actor) => {
      const result = await db.query<{ id: string; available: number }>(
        `
        SELECT id,stock-held AS available FROM enab.sku
        WHERE id=$1 AND enab.has_permission($2,'stock.manage',shop_id)`,
        [z.uuid().parse(skuId), actor],
      );
      if (!result.rows[0]) throw new ForbiddenException();
      return result.rows[0];
    });
  }

  placeConfirmed(
    identity: VerifiedIdentity,
    key: string,
    confirmed: z.input<typeof quote>,
    holdSeconds: number,
  ) {
    const body = quote.parse(confirmed);
    const requestKey = z.string().min(1).max(160).parse(key);
    const ttl = z.number().int().positive().max(86400).parse(holdSeconds);
    return withActor(this.pool, identity, async (db, actor) => {
      const allowed = await db.query(
        "SELECT 1 WHERE enab.has_permission($1,'order.place',$1)",
        [actor],
      );
      if (!allowed.rowCount) throw new ForbiddenException();
      // Only the v2.1 procedure and its triggers may alter stock or reservations.
      await db.query(
        "SELECT enab.place_order($1::text,$2::jsonb,clock_timestamp()+make_interval(secs => $3::int))",
        [requestKey, JSON.stringify(body), ttl],
      );
      const result = await db.query<{
        id: string;
        status: string;
        total: string;
      }>(
        `
        SELECT o.id,o.status,o.total::text FROM enab.sales_order o
        JOIN enab.order_item i ON i.order_id=o.id AND i.shop_id=o.shop_id
        WHERE o.buyer_id=$1 AND o.request_key=$2 AND o.shop_id=$3 AND o.currency='VND'
        GROUP BY o.id HAVING sum(i.line_total)=o.subtotal AND count(i.line_total)=count(*)
        AND o.total=$4::bigint`,
        [actor, requestKey, body.shop_id, body.total],
      );
      if (result.rows.length !== 1) throw new ConflictException();
      return result.rows[0]!;
    });
  }
}
