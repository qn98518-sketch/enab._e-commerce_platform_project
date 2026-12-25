import { Injectable, Inject } from "@nestjs/common";
import { randomBytes } from "node:crypto";
import {
  SharedDb,
  Context as C,
  Page,
  Row,
  Tx,
  one,
  rows,
  shop,
  log,
  sql,
  z,
  requireState,
} from "./base";
import {
  draft,
  edit,
  invitation,
  ticket,
  reply,
  response,
} from "../seller/contracts";
import { settings } from "../config";
import { hashToken } from "../auth/session.service";

type Draft = Row & { shop_id: string; status: string; revision: number };
async function lock(tx: Tx, id: string): Promise<Draft> {
  return one(
    tx,
    sql`select l.id,l.title name,l.description,l.attributes->>'alt' alt,l.revision,l.status,p.shop_id from listing l join product p on p.id=l.product_id where l.id=${id} for update of l`,
  );
}
async function access(
  tx: Tx,
  c: C,
  id: string,
  write: boolean,
): Promise<Draft> {
  const row = await lock(tx, id);
  const auth = await one(
    tx,
    sql`select has_permission(actor(),'draft.delegate',${row.shop_id}) as owner,can_assist_draft(actor(),${id},${write}) helper`,
  );
  if (!auth.owner) {
    await one(
      tx,
      sql`select id from draft_grant where listing_id=${id} and helper_id=actor() and status='active' and can_assist_draft(actor(),${id},${write}) for update`,
    );
    const g = await one<{ id: string }>(
      tx,
      sql`select id from draft_grant where listing_id=${id} and helper_id=actor() and status='active' and expires_at>clock_timestamp() and revoked_at is null and (not ${write} or can_edit) and can_assist_draft(actor(),${id},${write})`,
    );
    await log(
      tx,
      c,
      "delegation",
      g.id,
      write ? "draft.updated" : "draft.viewed",
    );
  }
  return row;
}
@Injectable()
export class SharedDrafts {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  async create(c: C, b: z.infer<typeof draft>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await shop(tx, c, "draft.delegate", b.storeId);
      const product = await one(
        tx,
        sql`insert into product(shop_id,category_id) select ${b.storeId},id from category where name='Local drafts' and active order by id limit 1 returning id`,
      );
      await tx.execute(
        sql`insert into listing(id,product_id,version,revision,title,description,attributes,created_by) values(${b.id},${product.id},1,1,${b.name},${b.description ?? ""},${JSON.stringify({ alt: b.alt ?? "" })}::jsonb,actor())`,
      );
      await log(tx, c, "draft", b.id, "draft.created");
      return lock(tx, b.id);
    });
  }
  async read(c: C, id: string): Promise<Row> {
    return this.db.run(c, (tx) => access(tx, c, id, false));
  }
  async update(c: C, id: string, b: z.infer<typeof edit>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await access(tx, c, id, true);
      requireState(
        ["draft", "needs_info"].includes(row.status) &&
          row.revision === b.revision,
      );
      await tx.execute(
        sql`update listing set title=coalesce(${b.name ?? null},title),description=coalesce(${b.description ?? null},description),attributes=attributes||${JSON.stringify({ alt: b.alt })}::jsonb,revision=revision+1,updated_by=actor() where id=${id} and revision=${b.revision}`,
      );
      await log(
        tx,
        c,
        "draft",
        id,
        "draft.updated",
        Object.keys(b).filter((k) => k !== "revision"),
      );
      return lock(tx, id);
    });
  }
  async complete(c: C, id: string, revision: number): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await lock(tx, id);
      await shop(tx, c, "draft.delegate", row.shop_id);
      requireState(
        ["draft", "needs_info"].includes(row.status) &&
          row.revision === revision,
      );
      await tx.execute(
        sql`update listing set status='archived' where id=${id}`,
      );
      const closed = await rows<{ id: string }>(
        tx,
        sql`update draft_grant set status='completed',closed_reason='draft closed' where listing_id=${id} and status in ('active','pending') returning id`,
      );
      for (const g of closed)
        await log(tx, c, "delegation", g.id, "delegation.completed");
      await log(tx, c, "draft", id, "draft.completed");
      return lock(tx, id);
    });
  }
}

const projection = sql`g.id,g.listing_id "draftId",g.invite_email email,g.helper_id "supporterId",g.invited_by "ownerId",g.invite_until "inviteUntil",g.expires_at "expiresAt",g.accepted_at "acceptedAt",g.revoked_at "revokedAt",case when g.can_edit then 'edit' else 'view' end permission,
 case when g.status='pending' and g.invite_until<=now() or g.status='active' and g.expires_at<=now() then 'expired' else g.status end status`;
async function owned(tx: Tx, id: string): Promise<Row> {
  return one(
    tx,
    sql`select ${projection} from draft_grant g join listing l on l.id=g.listing_id join product p on p.id=l.product_id where g.id=${id} and g.invited_by=actor() and has_permission(actor(),'draft.delegate',p.shop_id)`,
  );
}
@Injectable()
export class SharedGrants {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  async invite(c: C, b: z.infer<typeof invitation>): Promise<Row> {
    const { GRANT_DAYS, INVITE_HOURS } = settings();
    requireState(GRANT_DAYS.includes(b.days));
    return this.db.run(c, async (tx) => {
      const row = await lock(tx, b.draftId);
      await shop(tx, c, "draft.delegate", row.shop_id);
      requireState(["draft", "needs_info"].includes(row.status));
      const prior = await rows(
        tx,
        sql`select id from draft_grant where listing_id=${b.draftId} and lower(invite_email)=${b.email} and ((status='pending' and invite_until>now()) or (status='active' and expires_at>now())) union all select id from account where id=actor() and lower(email)=${b.email}`,
      );
      requireState(!prior.length);
      const token = randomBytes(32).toString("hex");
      const { id } = await one<{ id: string }>(
        tx,
        sql`insert into draft_grant(listing_id,invited_by,invite_email,can_edit,status,invite_until,expires_at) values(${b.draftId},actor(),${b.email},${b.permission === "edit"},'pending',now()+make_interval(hours=>${INVITE_HOURS}),now()+make_interval(hours=>${INVITE_HOURS},days=>${b.days})) returning id`,
      );
      await tx.execute(
        sql`insert into cuog.invite_secret values(${id},${hashToken(token)},${b.days})`,
      );
      await log(tx, c, "delegation", id, "delegation.invited");
      return { ...(await owned(tx, id)), localToken: token };
    });
  }
  async list(c: C, p: Page): Promise<Row[]> {
    return this.db.run(c, (tx) =>
      rows(
        tx,
        sql`select ${projection} from draft_grant g join listing l on l.id=g.listing_id join product p on p.id=l.product_id where g.invited_by=actor() and has_permission(actor(),'draft.delegate',p.shop_id) order by g.invited_at desc,g.id limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  async detail(c: C, id: string): Promise<Row> {
    return this.db.run(c, (tx) => owned(tx, id));
  }
  async accept(c: C, id: string, token: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const row = await one(
        tx,
        sql`select g.status,s.digest,s.days from draft_grant g join cuog.invite_secret s on s.grant_id=g.id join account a on lower(a.email)=g.invite_email and a.id=actor() where g.id=${id} for update of g`,
      );
      requireState(row.status === "pending");
      requireState(row.digest === hashToken(token));
      const accepted = await one(
        tx,
        sql`select accept_draft_invite(actor(),${id}) ok`,
      );
      requireState(accepted.ok === true);
      await log(tx, c, "delegation", id, "delegation.accepted");
      await tx.execute(
        sql`update cuog.invite_secret set digest=null where grant_id=${id}`,
      );
      return one(
        tx,
        sql`update draft_grant g set expires_at=greatest(invite_until,accepted_at+make_interval(days=>${row.days})) where id=${id} returning ${projection}`,
      );
    });
  }
  async revoke(c: C, id: string, reason?: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const prior = await owned(tx, id);
      if (prior.status === "revoked") return prior;
      const result = await rows(
        tx,
        sql`update draft_grant set status='revoked',revoked_at=now(),revoked_by=actor(),closed_reason=${reason ?? null} where id=${id} and status in ('pending','active') returning id`,
      );
      requireState(result.length === 1);
      await tx.execute(
        sql`update cuog.invite_secret set digest=null where grant_id=${id}`,
      );
      await log(tx, c, "delegation", id, "delegation.revoked", [], reason);
      return owned(tx, id);
    });
  }
  async history(c: C, id: string, p: Page): Promise<Row[]> {
    return this.db.run(c, async (tx) => {
      await owned(tx, id);
      return rows(
        tx,
        sql`select actor_id "actorId",action,created_at "createdAt",changed_fields,reason from audit_event where entity_type='delegation' and entity_id=${id} order by created_at desc,id limit ${p.limit} offset ${p.offset}`,
      );
    });
  }
}
@Injectable()
export class SharedSupport {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  async preference(id: string): Promise<Row> {
    return this.db.run(id, (tx) =>
      one(
        tx,
        sql`select coalesce((preferences->>'simple')::boolean,false) simple from account where id=actor()`,
      ),
    );
  }
  async savePreference(id: string, simple: boolean): Promise<Row> {
    return this.db.run(id, (tx) =>
      one(
        tx,
        sql`update account set preferences=preferences||jsonb_build_object('simple',${simple}::boolean) where id=actor() returning (preferences->>'simple')::boolean simple`,
      ),
    );
  }
  async create(c: C, b: z.infer<typeof ticket>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await shop(tx, c, "shop.edit", b.storeId);
      const r = await one(
        tx,
        sql`insert into ticket(id,requester_id,topic,detail,status) values(${b.id},actor(),${b.category},${b.description},'open') returning *`,
      );
      await tx.execute(
        sql`insert into cuog.ticket_context(ticket_id,shop_id) values(${b.id},${b.storeId})`,
      );
      await log(tx, c, "ticket", b.id, "ticket.opened");
      return r;
    });
  }
  async list(c: C, p: Page): Promise<Row[]> {
    return this.db.run(c, (tx) =>
      rows(
        tx,
        sql`select t.* from ticket t join cuog.ticket_context k on t.id=k.ticket_id where t.requester_id=actor() and t.settlement_id is null and has_permission(actor(),'shop.edit',k.shop_id) order by t.updated_at desc limit ${p.limit} offset ${p.offset}`,
      ),
    );
  }
  private async authorize(tx: Tx, id: string, agent: boolean): Promise<Row> {
    const access = agent
      ? sql`t.requester_id<>actor() and exists(select from public.users where id=actor() and support_agent)`
      : sql`t.requester_id=actor() and has_permission(actor(),'shop.edit',k.shop_id)`;
    return one(
      tx,
      sql`select t.* from ticket t join cuog.ticket_context k on k.ticket_id=t.id where t.id=${id} and t.settlement_id is null and ${access} for update of t`,
    );
  }
  async thread(c: C, id: string, p: Page, agent = false): Promise<Row> {
    return this.db.run(c, async (tx) => ({
      ...(await this.authorize(tx, id, agent)),
      messages: await rows(
        tx,
        sql`select * from ticket_reply where ticket_id=${id} order by created_at limit ${p.limit} offset ${p.offset}`,
      ),
    }));
  }
  async append(
    c: C,
    id: string,
    b: z.infer<typeof reply> | z.infer<typeof response>,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const t = await this.authorize(tx, id, "status" in b);
      requireState(t.status !== "closed");
      const status =
        "status" in b
          ? b.status === "answered"
            ? "needs_info"
            : "closed"
          : "open";
      await tx.execute(
        sql`update ticket set status=${status},resolved_at=case when ${status}::text='closed' then now() end where id=${id}`,
      );
      await log(tx, c, "ticket", id, "ticket." + status);
      return one(
        tx,
        sql`insert into ticket_reply(id,ticket_id,author_id,body) values(${b.id},${id},actor(),${b.message}) returning *`,
      );
    });
  }
}
