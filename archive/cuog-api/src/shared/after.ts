import { Injectable, Inject } from "@nestjs/common";
import {
  SharedDb,
  AuthRequest as Req,
  Row,
  Page,
  Tx,
  one,
  rows,
  shop,
  log,
  notify,
  sql,
  z,
  operator,
  requireState,
} from "./base";
import {
  claim,
  answer,
  evidence,
  decision,
  message,
  template,
} from "../after/contracts";
import { Live } from "../after/live";

@Injectable()
export class SharedAfter {
  constructor(
    @Inject(SharedDb) private readonly db: SharedDb,
    @Inject(Live) private readonly live: Live,
  ) {}
  async claim(c: Req, b: z.infer<typeof claim>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const o = await one<{ id: string; shop_id: string }>(
        tx,
        sql`select o.id,o.shop_id from order_item i join sales_order o on i.order_id=o.id where i.id=${b.lineId} and o.buyer_id=actor() and o.status in ('delivered','completed') and has_permission(actor(),'order.mine',actor()) for update of o`,
      );
      const row = await one(
        tx,
        sql`insert into return_case(id,item_id,order_id,buyer_id,quantity,reason,status,requested_resolution) values(${b.id},${b.lineId},${o.id},actor(),${b.quantity},${b.reason},'opened','refund') returning *`,
      );
      if (b.evidence)
        await tx.execute(
          sql`insert into cuog.evidence values(gen_random_uuid(),${b.id},actor(),${b.evidence})`,
        );
      await notify(tx, o.shop_id, "return", b.id, b.id);
      await log(tx, c, "return", b.id, "return.opened");
      return row;
    });
  }
  async returns(c: Req, p: Page): Promise<Row[]> {
    return this.db.run(c, async (tx) =>
      rows(
        tx,
        sql`select r.* from return_case r join sales_order o on r.order_id=o.id where o.shop_id=${await shop(tx, c, "return.respond")} order by r.created_at desc,r.id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  private async owned(tx: Tx, c: Req, id: string): Promise<Row> {
    return one(
      tx,
      sql`select r.* from return_case r join sales_order o on r.order_id=o.id where r.id=${id} and o.shop_id=${await shop(tx, c, "return.respond")} for update of r`,
    );
  }
  async detail(c: Req, id: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await this.owned(tx, c, id);
      const refunds = await rows(
        tx,
        sql`select id,status,amount from refund where case_id=${id} order by created_at desc`,
      );
      return {
        ...row,
        refunds,
        refund_status: refunds[0]?.status,
        refund_amount: refunds[0]?.amount,
        evidence: await rows(
          tx,
          sql`select * from cuog.evidence where case_id=${id}`,
        ),
      };
    });
  }
  async respond(c: Req, id: string, b: z.infer<typeof answer>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await this.owned(tx, c, id);
      requireState(
        row.status === "opened" ||
          row.status === "needs_info" ||
          (row.status === "reviewing" && b.dispute),
      );
      await log(tx, c, "return", id, "return.responded");
      return one(
        tx,
        sql`update return_case set status=${b.dispute ? "disputed" : "reviewing"},reply=${b.response} where id=${id} returning *`,
      );
    });
  }
  async evidence(
    c: Req,
    id: string,
    b: z.infer<typeof evidence>,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await this.owned(tx, c, id);
      requireState(
        ["opened", "needs_info", "disputed", "reviewing"].includes(
          String(row.status),
        ),
      );
      await log(tx, c, "return", id, "return.evidence");
      return one(
        tx,
        sql`insert into cuog.evidence values(${b.id},${id},actor(),${b.evidence}) returning *`,
      );
    });
  }
  async decide(c: Req, id: string, b: z.infer<typeof decision>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "operations");
      const [row] = await rows(
        tx,
        sql`update return_case set status=${b.approve ? "approved" : "rejected"},decision_by=actor(),decision_reason=${b.reason},decision_at=now() where id=${id} and status in ('opened','disputed','reviewing','received') returning *`,
      );
      requireState(!!row);
      if (b.approve) {
        const [refund] = await rows(
          tx,
          sql`insert into refund(order_id,payment_id,case_id,request_key,amount,status,approved_by,approved_at)
 select r.order_id,p.id,r.id,'return:'||r.id,least(ceil((i.line_total-coalesce(i.allocated_discount,0))::numeric*r.quantity/i.quantity),
 i.line_total-coalesce(i.allocated_discount,0)-(select coalesce(sum(f.amount),0) from refund f join return_case rc on rc.id=f.case_id where rc.item_id=i.id and f.status<>'failed')),'pending',actor(),now()
 from return_case r join order_item i on i.id=r.item_id join payment p on p.order_id=r.order_id and p.status='succeeded' where r.id=${id} returning id`,
        );
        requireState(!!refund);
      }
      await log(tx, c, "return", id, "return.decided");
      return row;
    });
  }
  async settle(c: Req, id: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      const [paid] = await rows(
        tx,
        sql`update refund set status='succeeded',settled_at=now() where request_key=${"return:" + id} and case_id=${id} and status='pending' returning id,status`,
      );
      requireState(!!paid);
      await log(tx, c, "return", id, "refund.mock_paid");
      return paid;
    });
  }
  async conversations(c: Req, p: Page): Promise<Row[]> {
    return this.db.run(c, async (tx) =>
      rows(
        tx,
        sql`select id,order_id,sku_id from conversation where shop_id=${await shop(tx, c, "inbox.reply")} order by id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  private async thread(
    tx: Tx,
    c: Req,
    id: string,
    buyer: boolean,
  ): Promise<{ shop_id: string; buyer_id: string; owner_id: string }> {
    const where = buyer
      ? sql`buyer_id=actor() and has_permission(actor(),'order.mine',actor())`
      : sql`shop_id=${await shop(tx, c, "inbox.reply")}`;
    return one(
      tx,
      sql`select shop_id,buyer_id,s.owner_id from conversation c join shop s on s.id=c.shop_id where c.id=${id} and ${where}`,
    );
  }
  async messages(c: Req, id: string, p: Page, buyer = false): Promise<Row[]> {
    return this.db.run(c, async (tx) => {
      await this.thread(tx, c, id, buyer);
      return rows(
        tx,
        sql`select m.*, (select min(read_at) from cuog.message_receipt where message_id=m.id) read_at from message m where conversation_id=${id} order by sent_at desc,id limit ${p.limit} offset ${p.offset}`,
      );
    });
  }
  async send(
    c: Req,
    id: string,
    b: z.infer<typeof message>,
    buyer = false,
  ): Promise<Row> {
    const result = await this.db.run(c, async (tx) => {
      const t = await this.thread(tx, c, id, buyer);
      const [created] = await rows(
        tx,
        sql`insert into message(conversation_id,sender_id,client_key,body) values(${id},actor(),${b.id},${b.body}) on conflict do nothing returning *`,
      );
      if (!created) {
        const [prior] = await rows(
          tx,
          sql`select * from message where client_key=${b.id} and sender_id=actor() and conversation_id=${id} and body=${b.body}`,
        );
        requireState(!!prior);
        return { row: prior, ids: [] };
      }
      if (buyer) await notify(tx, t.shop_id, "message", id, String(created.id));
      await tx.execute(
        sql`insert into outbox(event_key,topic,entity_id,correlation_id) values(${"message:" + created.id},'message.created',${created.id},${c.requestId})`,
      );
      return { row: created, ids: [buyer ? t.owner_id : t.buyer_id] };
    });
    await this.live.refresh(result.ids);
    return result.row;
  }
  async read(c: Req, id: string, buyer = false): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await this.thread(tx, c, id, buyer);
      const count = await rows(
        tx,
        sql`insert into cuog.message_receipt(message_id,account_id) select id,actor() from message where conversation_id=${id} and sender_id<>actor() on conflict do nothing returning message_id`,
      );
      return { changed: count.length };
    });
  }
  async templates(c: Req, p: Page): Promise<Row[]> {
    return this.db.run(c, async (tx) =>
      rows(
        tx,
        sql`select * from cuog.quick_reply where shop_id=${await shop(tx, c, "inbox.reply")} order by title,id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  async createTemplate(c: Req, b: z.infer<typeof template>): Promise<Row> {
    return this.db.run(c, async (tx) =>
      one(
        tx,
        sql`insert into cuog.quick_reply values(${b.id},${await shop(tx, c, "inbox.reply")},${b.title},${b.body}) returning *`,
      ),
    );
  }
  async verification(c: Req, id: string, key: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "operations");
      await notify(tx, id, "verification", id, key);
      return { received: true };
    });
  }
  async notifications(c: Req, p: Page): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "shop.edit");
      await tx.execute(
        sql`insert into notification(recipient_id,event_key,body) select actor(),shop_id||':deadline:'||id,jsonb_build_object('kind','deadline','target',id,'store',shop_id)::text from sales_order where shop_id=${s} and confirm_by between now() and now()+interval '1 day' and status='pending' on conflict do nothing`,
      );
      const scope = sql`recipient_id=actor() and event_key like ${s + ":%"}`;
      const items = await rows(
        tx,
        sql`select id,body,read_at,created_at from notification where ${scope} order by created_at desc limit ${p.limit} offset ${p.offset}`,
      );
      return {
        ...(await one(
          tx,
          sql`select count(*)::int unread from notification where ${scope} and read_at is null`,
        )),
        items: items.map((item) => {
          const body = JSON.parse(String(item.body));
          return { ...item, kind: body.kind, target: body.target };
        }),
      };
    });
  }
  async mark(c: Req, id?: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "shop.edit");
      const changed = await rows(
        tx,
        sql`update notification set read_at=now() where recipient_id=actor() and event_key like ${s + ":%"} and read_at is null ${id ? sql`and id=${id}` : sql.empty()} returning id`,
      );
      return { changed: changed.length };
    });
  }
}
