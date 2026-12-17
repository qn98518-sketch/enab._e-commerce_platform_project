import { Injectable, Inject } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Database } from "../database/database";
import { Tx, record } from "../seller/audit";
import { Page } from "../seller/contracts";
import {
  Row,
  one,
  rows,
  operator,
  store,
  requireState,
} from "../common/commerce";
import {
  claim,
  answer,
  evidence,
  decision,
  message,
  messagePage,
  template,
} from "./contracts";
import { Live } from "./live";
type Case = Row & { id: string; status: string };
@Injectable()
export class AfterService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(Live) private readonly live: Live,
  ) {}
  private async notify(
    tx: Tx,
    s: string,
    kind: string,
    target: string,
    key: string,
  ): Promise<void> {
    await tx.execute(sql`insert into notifications(user_id,store_id,kind,target,event_key)
 select user_id,store_id,${kind},${target},${kind + ":" + key} from memberships where store_id=${s} and role='owner' on conflict do nothing`);
  }
  async claim(req: AuthRequest, b: z.infer<typeof claim>): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const line = await one<{ store_id: string; quantity: number }>(
        tx,
        sql`select l.store_id,l.quantity from order_lines l join seller_orders o on o.id=l.order_id where l.id=${b.lineId} and o.buyer_id=${req.actor.userId} and o.status in ('delivered','completed') for update of o`,
      );
      const total = await one<{ used: number }>(
        tx,
        sql`select coalesce(sum(quantity),0)::int used from return_requests where line_id=${b.lineId} and status!='rejected'`,
      );
      requireState(total.used + b.quantity <= line.quantity);
      const [created] = await rows(
        tx,
        sql`insert into return_requests(id,line_id,quantity,reason) values(${b.id},${b.lineId},${b.quantity},${b.reason}) on conflict do nothing returning *`,
      );
      requireState(!!created);
      if (b.evidence)
        await tx.execute(
          sql`insert into return_evidence values(gen_random_uuid(),${b.id},${req.actor.userId},${b.evidence})`,
        );
      await this.notify(tx, line.store_id, "return", b.id, b.id);
      await record(tx, req, "return", b.id, "return.opened");
      return created;
    });
  }
  async returns(req: AuthRequest, p: Page): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select r.*,l.order_id from return_requests r join order_lines l on l.id=r.line_id where l.store_id=${await store(tx, req)} order by r.created_at desc,r.id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  private async owned(tx: Tx, req: AuthRequest, id: string): Promise<Case> {
    return one<Case>(
      tx,
      sql`select r.*,l.order_id,f.status refund_status,f.amount refund_amount from return_requests r join order_lines l on l.id=r.line_id left join refunds f on f.return_id=r.id where r.id=${id} and l.store_id=${await store(tx, req)} for update of r`,
    );
  }
  async detail(req: AuthRequest, id: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => ({
      ...(await this.owned(tx, req, id)),
      evidence: await rows(
        tx,
        sql`select * from return_evidence where return_id=${id} order by created_at`,
      ),
    }));
  }
  async respond(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof answer>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const r = await this.owned(tx, req, id);
      requireState(
        r.status === "submitted" || (r.status === "responded" && b.dispute),
      );
      await record(
        tx,
        req,
        "return",
        id,
        b.dispute ? "return.disputed" : "return.responded",
      );
      return one(
        tx,
        sql`update return_requests set response=${b.response},status=${b.dispute ? "disputed" : "responded"} where id=${id} returning *`,
      );
    });
  }
  async evidence(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof evidence>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const r = await this.owned(tx, req, id);
      requireState(!["approved", "rejected"].includes(r.status));
      const [entry] = await rows(
        tx,
        sql`insert into return_evidence(id,return_id,actor_id,evidence) values(${b.id},${id},${req.actor.userId},${b.evidence}) on conflict do nothing returning *`,
      );
      requireState(!!entry);
      await record(tx, req, "return", id, "return.evidence", {
        evidenceId: b.id,
      });
      return entry;
    });
  }
  async decide(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof decision>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "operations");
      const r = await one<Case & { order_id: string }>(
        tx,
        sql`select r.*,o.id order_id from return_requests r join order_lines l on l.id=r.line_id join seller_orders o on o.id=l.order_id where r.id=${id} for update of o,r`,
      );
      requireState(!["approved", "rejected"].includes(r.status));
      if (b.approve) {
        const [refund] = await rows(
          tx,
          sql`insert into refunds(id,return_id,amount,status)
 select gen_random_uuid(),r.id,l.unit_price*r.quantity,'pending' from return_requests r join order_lines l on l.id=r.line_id join seller_orders o on o.id=l.order_id
 where r.id=${id} and l.unit_price>0 and o.payment_status='captured' and l.unit_price*r.quantity<=o.captured-
 (select coalesce(sum(f.amount),0) from refunds f join return_requests rr on rr.id=f.return_id join order_lines ll on ll.id=rr.line_id where ll.order_id=${r.order_id}) returning id`,
        );
        requireState(!!refund);
      }
      await record(
        tx,
        req,
        "return",
        id,
        "return.decided",
        { approved: b.approve },
        undefined,
        b.reason,
      );
      return one(
        tx,
        sql`update return_requests set status=${b.approve ? "approved" : "rejected"} where id=${id} returning status`,
      );
    });
  }
  async settle(req: AuthRequest, id: string, key: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      // Serialize a key even before its first use, including retries for a different return.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"refund:" + key.toLowerCase()}, 0))`,
      );
      const [existing] = await rows(
        tx,
        sql`select id,status,return_id from refunds where settlement_key=${key}`,
      );
      if (existing) {
        requireState(existing.return_id === id.toLowerCase());
        return { id: existing.id, status: existing.status };
      }
      // Serialize late refunds against settlement creation and payout checks.
      await one(
        tx,
        sql`select o.id from seller_orders o join order_lines l on l.order_id=o.id
        join return_requests r on r.line_id=l.id where r.id=${id} for update of o`,
      );
      const [refund] = await rows(
        tx,
        sql`update refunds set status='paid',settlement_key=${key} where return_id=${id}
          and status='pending' returning id,status`,
      );
      requireState(!!refund);
      await record(tx, req, "return", id, "refund.mock_paid");
      return refund;
    });
  }
  async conversations(req: AuthRequest, p: Page): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select c.id,o.id order_id,o.reference from conversations c join seller_orders o on o.id=c.order_id where o.store_id=${await store(tx, req)} order by o.placed_at desc,c.id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  private async thread(
    tx: Tx,
    req: AuthRequest,
    id: string,
    buyer: boolean,
  ): Promise<{ store_id: string; buyer_id: string }> {
    const scope = buyer
      ? sql`o.buyer_id=${req.actor.userId}`
      : sql`o.store_id=${await store(tx, req)}`;
    return one(
      tx,
      sql`select o.store_id,o.buyer_id from conversations c join seller_orders o on o.id=c.order_id where c.id=${id} and ${scope}`,
    );
  }
  async messages(
    req: AuthRequest,
    id: string,
    p: z.infer<typeof messagePage>,
    buyer = false,
  ): Promise<Row[]> {
    return this.db.db.transaction(async (tx) => {
      await this.thread(tx, req, id, buyer);
      if (p.after !== undefined)
        return rows(
          tx,
          sql`select * from messages where conversation_id=${id}
            and sequence > ${p.after}::bigint order by sequence limit ${p.limit}`,
        );
      return rows(
        tx,
        sql`select * from messages where conversation_id=${id} order by sent_at desc,id limit ${p.limit} offset ${p.offset}`,
      );
    });
  }
  async read(req: AuthRequest, id: string, buyer = false): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await this.thread(tx, req, id, buyer);
      const result = await tx.execute(
        sql`update messages set read_at=now() where conversation_id=${id} and sender_id!=${req.actor.userId} and read_at is null`,
      );
      return { changed: result.rowCount };
    });
  }
  async send(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof message>,
    buyer = false,
  ): Promise<Row> {
    const result = await this.db.db.transaction(async (tx) => {
      const thread = await this.thread(tx, req, id, buyer);
      // Allocate cursors in commit order for each conversation. This avoids a
      // later commit receiving a cursor that a reconnect has already passed.
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtextextended(${"message:" + id.toLowerCase()}, 0))`,
      );
      const [created] = await rows(
        tx,
        sql`insert into messages(id,conversation_id,sender_id,body) values(${b.id},${id},${req.actor.userId},${b.body}) on conflict do nothing returning *`,
      );
      if (!created) {
        const [same] = await rows(
          tx,
          sql`select * from messages where id=${b.id} and conversation_id=${id} and sender_id=${req.actor.userId} and body=${b.body}`,
        );
        requireState(!!same);
        return { message: same, recipients: [] };
      }
      if (buyer) await this.notify(tx, thread.store_id, "message", id, b.id);
      const owners = await rows<{ user_id: string }>(
        tx,
        sql`select user_id from memberships where store_id=${thread.store_id} and role='owner'`,
      );
      return {
        message: created,
        recipients: buyer ? owners.map((o) => o.user_id) : [thread.buyer_id],
      };
    });
    await this.live.refresh(result.recipients);
    return result.message;
  }
  async templates(req: AuthRequest, p: Page): Promise<Row[]> {
    return this.db.db.transaction(async (tx) =>
      rows(
        tx,
        sql`select * from quick_replies where store_id=${await store(tx, req)} order by title,id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  async createTemplate(
    req: AuthRequest,
    b: z.infer<typeof template>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const [item] = await rows(
        tx,
        sql`insert into quick_replies values(${b.id},${await store(tx, req)},${b.title},${b.body}) on conflict do nothing returning *`,
      );
      requireState(!!item);
      return item;
    });
  }
  async verification(
    req: AuthRequest,
    id: string,
    eventId: string,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "operations");
      await this.notify(tx, id, "verification", id, eventId);
      return { received: true };
    });
  }
  async notifications(req: AuthRequest, p: Page): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      await tx.execute(
        sql`insert into notifications(user_id,store_id,kind,target,event_key) select ${req.actor.userId},store_id,'deadline',id,'deadline:'||id from seller_orders where store_id=${s} and status in ('pending','confirmed','preparing') and due_at between now() and now()+interval '24 hours' on conflict do nothing`,
      );
      const scope = sql`user_id=${req.actor.userId} and store_id=${s}`;
      return {
        ...(await one(
          tx,
          sql`select count(*)::int unread from notifications where ${scope} and read_at is null`,
        )),
        items: await rows(
          tx,
          sql`select id,kind,target,created_at,read_at from notifications where ${scope} order by created_at desc,id limit ${p.limit} offset ${p.offset}`,
        ),
      };
    });
  }
  async mark(req: AuthRequest, id?: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const result = await tx.execute(
        sql`update notifications set read_at=now() where user_id=${req.actor.userId} and store_id=${await store(tx, req)} and read_at is null ${id ? sql`and id=${id}` : sql.empty()}`,
      );
      return { changed: result.rowCount };
    });
  }
}
