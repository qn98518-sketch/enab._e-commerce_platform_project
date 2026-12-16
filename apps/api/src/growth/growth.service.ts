import { Injectable, Inject } from "@nestjs/common";
import { Database } from "../database/database";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { record } from "../seller/audit";
import { one, rows, Row, store, requireState } from "../common/commerce";
import { inPeriod } from "../finance/finance.service";
import {
  analytics,
  expense,
  changeCost,
  promotion,
  changeOffer,
  review,
  reply,
  period,
  listing,
} from "./contracts";
type Range = z.infer<typeof period>;
type List = z.infer<typeof listing>;
type Offer = z.infer<typeof promotion> | z.infer<typeof changeOffer>;
function expenseRange(q: Range) {
  return sql`incurred_at>=coalesce(${q.from ?? null}::timestamptz,'-infinity') and incurred_at<coalesce(${q.to ?? null}::timestamptz,'infinity')`;
}
@Injectable()
export class GrowthService {
  constructor(@Inject(Database) private readonly db: Database) {}
  async analytics(
    req: AuthRequest,
    q: z.infer<typeof analytics>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      await one(
        tx,
        sql`select id from skus where product_id=${q.productId} and store_id=${s}`,
      );
      return one(
        tx,
        sql`select count(*)>0 has_data,
 case when count(*)>0 then coalesce(sum(l.quantity) filter(where o.status='completed'),0) end units_sold,
 case when count(*)>0 then count(distinct o.id) filter(where o.status='completed') end valid_orders,
 case when count(*)>0 then coalesce(sum((select sum(quantity) from return_requests r where r.line_id=l.id and status='approved')),0) end returned_units
 from order_lines l join skus k on k.id=l.sku_id join seller_orders o on o.id=l.order_id where l.store_id=${s} and k.product_id=${q.productId}
 and o.placed_at>=coalesce(${q.from ?? null}::timestamptz,'-infinity') and o.placed_at<coalesce(${q.to ?? null}::timestamptz,'infinity')`,
      );
    });
  }
  async profit(req: AuthRequest, q: Range): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      return one(
        tx,
        sql`select totals.*,net-costs estimated_profit,'VND' currency from (select
 (select coalesce(sum(net),0) from settlement_totals s where store_id=${s} and ${inPeriod(q)}) net,
 (select coalesce(sum(amount),0) from expenses where store_id=${s} and ${expenseRange(q)}) costs) totals`,
      );
    });
  }
  async costs(req: AuthRequest, q: List): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select * from expenses where store_id=${await store(tx, req)} and ${expenseRange(q)} order by incurred_at desc,id limit ${q.limit} offset ${q.offset}`,
      ),
    );
  }
  async cost(
    req: AuthRequest,
    b: z.infer<typeof expense> | z.infer<typeof changeCost>,
    id?: string,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      const [item] = await rows(
        tx,
        "id" in b
          ? sql`insert into expenses(id,store_id,amount,incurred_at,description) values(${b.id},${s},${b.amount},${b.incurredAt},${b.description}) on conflict do nothing returning *`
          : sql`update expenses set amount=${b.amount},incurred_at=${b.incurredAt},description=${b.description},revision=revision+1 where store_id=${s} and id=${id} and revision=${b.revision} returning *`,
      );
      requireState(!!item);
      await record(tx, req, "finance", String(item.id), "expense.saved", {
        revision: item.revision,
      });
      return item;
    });
  }
  async offers(req: AuthRequest, q: List): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select p.*,array_agg(i.sku_id) skus,case when stopped_at is not null then 'stopped' when end_at<=now() then 'expired' else 'draft' end status from promotions p join promotion_items i on i.promotion_id=p.id where p.store_id=${await store(tx, req)} group by p.id order by p.start_at desc,p.id limit ${q.limit} offset ${q.offset}`,
      ),
    );
  }
  async offer(req: AuthRequest, b: Offer, existing?: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      const id = "id" in b ? b.id : existing;
      requireState(
        !!id &&
          Date.parse(b.to) > Date.now() &&
          new Set(b.skus).size === b.skus.length,
      );
      const eligible = await rows(
        tx,
        sql`select id from skus where store_id=${s} and stock>0 and id in (${sql.join(
          b.skus.map((v) => sql`${v}`),
          sql`,`,
        )})`,
      );
      requireState(eligible.length === b.skus.length);
      const [saved] = await rows(
        tx,
        "id" in b
          ? sql`insert into promotions(id,store_id,title,start_at,end_at,percent,budget) values(${id},${s},${b.title},${b.from},${b.to},${b.percent},${b.budget}) on conflict do nothing returning *`
          : sql`update promotions set title=${b.title},start_at=${b.from},end_at=${b.to},percent=${b.percent},budget=${b.budget},revision=revision+1 where store_id=${s} and id=${id} and revision=${b.revision} and stopped_at is null returning *`,
      );
      requireState(!!saved);
      await tx.execute(
        sql`delete from promotion_items where promotion_id=${id} and store_id=${s}`,
      );
      await tx.execute(
        sql`insert into promotion_items values ${sql.join(
          b.skus.map((k) => sql`(${s},${id},${k})`),
          sql`,`,
        )}`,
      );
      await record(tx, req, "promotion", id, "promotion.saved", {
        revision: saved.revision,
      });
      return { ...saved, status: "draft", skus: b.skus };
    });
  }
  async stop(req: AuthRequest, id: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const saved = await one(
        tx,
        sql`update promotions set stopped_at=now(),revision=revision+1 where store_id=${await store(tx, req)} and id=${id} and stopped_at is null returning *`,
      );
      await record(tx, req, "promotion", id, "promotion.stopped");
      return saved;
    });
  }
  async reviews(req: AuthRequest, q: List): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select r.*,a.body reply from store_reviews r join order_lines l on l.id=r.line_id left join review_replies a on a.review_id=r.id where l.store_id=${await store(tx, req)} order by r.created_at desc,r.id limit ${q.limit} offset ${q.offset}`,
      ),
    );
  }
  async review(req: AuthRequest, b: z.infer<typeof review>): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await one(
        tx,
        sql`select 1 from order_lines l join seller_orders o on o.id=l.order_id where l.id=${b.lineId} and buyer_id=${req.actor.userId} and status='completed'`,
      );
      const [created] = await rows(
        tx,
        sql`insert into store_reviews(id,line_id,rating,body,display_name) values(gen_random_uuid(),${b.lineId},${b.rating},${b.body},${b.publicName ?? null}) on conflict do nothing returning *`,
      );
      requireState(!!created);
      return created;
    });
  }
  async reply(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof reply>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await one(
        tx,
        sql`select 1 from store_reviews r join order_lines l on l.id=r.line_id where r.id=${id} and l.store_id=${await store(tx, req)}`,
      );
      const [created] = await rows(
        tx,
        sql`insert into review_replies(review_id,actor_id,body) values(${id},${req.actor.userId},${b.body}) on conflict do nothing returning *`,
      );
      requireState(!!created);
      await record(tx, req, "review", id, "review.replied");
      return created;
    });
  }
}
