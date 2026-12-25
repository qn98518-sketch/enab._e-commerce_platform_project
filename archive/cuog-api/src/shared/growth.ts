import { Inject, Injectable } from "@nestjs/common";
import {
  SharedDb,
  AuthRequest as Req,
  Row,
  one,
  rows,
  shop,
  log,
  sql,
  z,
  requireState,
} from "./base";
import {
  period,
  listing,
  analytics,
  expense,
  changeCost,
  promotion,
  changeOffer,
  review,
  reply,
} from "../growth/contracts";
import { bounds } from "./finance";
type Query = z.infer<typeof listing>;
function range(q: z.infer<typeof period>, field: string) {
  const col = sql.identifier(field);
  return sql`${col}>=coalesce(${q.from ?? null}::timestamptz,'-infinity') and ${col}<coalesce(${q.to ?? null}::timestamptz,'infinity')`;
}
@Injectable()
export class SharedGrowth {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  async analytics(c: Req, q: z.infer<typeof analytics>): Promise<Row> {
    return this.db.run(c, async (tx) =>
      one(
        tx,
        sql`select count(distinct o.id) orders,coalesce(sum(i.quantity),0) units,coalesce(sum(i.line_total-coalesce(i.allocated_discount,0)),0) revenue
 from sales_order o join order_item i on i.order_id=o.id join sku k on k.id=i.sku_id where o.shop_id=${await shop(tx, c, "finance.read")} and o.status='completed' and ${range(q, "completed_at")} and (k.product_id::text=${q.productId} or k.legacy_id=${q.productId})`,
      ),
    );
  }
  async profit(c: Req, q: z.infer<typeof period>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "finance.read");
      return one(
        tx,
        sql`select *,net-costs profit from (select coalesce((select sum(net_vnd) from settlement_total s where shop_id=${s} and ${bounds(q)}),0) net,coalesce((select sum(amount) from expense where shop_id=${s} and ${range(q, "incurred_on")}),0) costs) a`,
      );
    });
  }
  async costs(c: Req, q: Query): Promise<Row> {
    return this.db.run(c, async (tx) => ({
      items: await rows(
        tx,
        sql`select e.*,coalesce(r.revision,1) revision from expense e left join cuog.revision r on entity_id=e.id where shop_id=${await shop(tx, c, "expense.manage")} and ${range(q, "incurred_on")} order by incurred_on desc,id limit ${q.limit} offset ${q.offset}`,
      ),
    }));
  }
  async cost(
    c: Req,
    b: z.infer<typeof expense> | z.infer<typeof changeCost>,
    id?: string,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "expense.manage");
      const day = sql`(${b.incurredAt}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date`;
      const key = "id" in b ? b.id : id!;
      if ("revision" in b) {
        await one(
          tx,
          sql`update expense set amount=${b.amount},note=${b.description},incurred_on=${day} where id=${key} and shop_id=${s} returning id`,
        );
      } else
        await tx.execute(
          sql`insert into expense(id,shop_id,amount,note,incurred_on) values(${key},${s},${b.amount},${b.description},${day})`,
        );
      await log(tx, c, "expense", key, "expense.saved");
      return one(
        tx,
        sql`insert into cuog.revision values(${key},1) on conflict(entity_id) do update set revision=revision.revision+1 where revision.revision=${"revision" in b ? b.revision : 0} returning entity_id id,revision`,
      );
    });
  }
  async offers(c: Req, q: Query): Promise<Row> {
    return this.db.run(c, async (tx) => ({
      items: await rows(
        tx,
        sql`select v.*,r.revision from voucher v left join cuog.revision r on entity_id=v.id where shop_id=${await shop(tx, c, "voucher.shop")} and ${range(q, "starts_at")} order by starts_at desc,id limit ${q.limit} offset ${q.offset}`,
      ),
    }));
  }
  async offer(
    c: Req,
    b: z.infer<typeof promotion> | z.infer<typeof changeOffer>,
    id?: string,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "voucher.shop");
      const key = "id" in b ? b.id : id!;
      requireState(
        Date.parse(b.to) > Date.now() && new Set(b.skus).size === b.skus.length,
      );
      if ("revision" in b) {
        await one(
          tx,
          sql`update voucher set title=${b.title},starts_at=${b.from},ends_at=${b.to},percent_off=${b.percent},budget_vnd=${b.budget},max_discount=${b.budget} where id=${key} and shop_id=${s} and published_at is null returning id`,
        );
        await tx.execute(sql`delete from voucher_sku where voucher_id=${key}`);
      } else
        await tx.execute(
          sql`insert into voucher(id,shop_id,code,title,starts_at,ends_at,percent_off,budget_vnd,max_discount) values(${key},${s},${key.replaceAll("-", "").slice(0, 12).toUpperCase()},${b.title},${b.from},${b.to},${b.percent},${b.budget},${b.budget})`,
        );
      for (const sku of b.skus)
        await tx.execute(
          sql`insert into voucher_sku(voucher_id,sku_id) values(${key},${sku})`,
        );
      await log(tx, c, "voucher", key, "voucher.saved");
      return one(
        tx,
        sql`insert into cuog.revision values(${key},1) on conflict(entity_id) do update set revision=revision.revision+1 where revision.revision=${"revision" in b ? b.revision : 0} returning entity_id id,revision`,
      );
    });
  }
  async stop(c: Req, id: string): Promise<Row> {
    return this.switchOffer(c, id, false);
  }
  async switchOffer(c: Req, id: string, enabled: boolean): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const data = await one(
        tx,
        sql`update voucher set enabled=${enabled} where id=${id} and shop_id=${await shop(tx, c, "voucher.shop")} returning id,enabled,code`,
      );
      await log(
        tx,
        c,
        "voucher",
        id,
        enabled ? "voucher.published" : "voucher.stopped",
      );
      return data;
    });
  }
  async reviews(c: Req, q: Query): Promise<Row> {
    return this.db.run(c, async (tx) => ({
      items: await rows(
        tx,
        sql`select item_id,stars,body,seller_reply from review join order_item i on i.id=item_id where i.shop_id=${await shop(tx, c, "inbox.reply")} and visibility='public' order by item_id limit ${q.limit} offset ${q.offset}`,
      ),
    }));
  }
  async review(c: Req, b: z.infer<typeof review>): Promise<Row> {
    return this.db.run(c, async (tx) =>
      one(
        tx,
        sql`insert into review(item_id,order_id,buyer_id,stars,body) select i.id,o.id,o.buyer_id,${b.rating},${b.body} from order_item i join sales_order o on o.id=i.order_id where i.id=${b.lineId} and o.buyer_id=actor() returning item_id`,
      ),
    );
  }
  async reply(c: Req, id: string, b: z.infer<typeof reply>): Promise<Row> {
    return this.db.run(c, async (tx) =>
      one(
        tx,
        sql`update review set seller_reply=${b.body},reply_by=actor(),replied_at=now() from order_item i where i.id=item_id and i.shop_id=${await shop(tx, c, "inbox.reply")} and item_id=${id} and visibility='public' and seller_reply is null returning item_id`,
      ),
    );
  }
}
