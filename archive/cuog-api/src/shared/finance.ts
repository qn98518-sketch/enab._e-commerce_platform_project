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
  operator,
  requireState,
} from "./base";
import {
  period,
  listing,
  create,
  dispute,
  resolve,
  payout,
  callback,
} from "../finance/contracts";
export function bounds(q: z.infer<typeof period>) {
  return sql`s.starts_on>=coalesce((${q.from ?? null}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date,'-infinity') and s.ends_on<=coalesce((${q.to ?? null}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date,'infinity')`;
}
const totals = sql`(select t.*,t.net_vnd net,coalesce(sum(amount) filter(where kind='sale'),0) gross,
 -coalesce(sum(amount) filter(where kind='fee'),0) fees,-coalesce(sum(amount) filter(where kind='refund'),0) refunds,
 coalesce(sum(amount) filter(where kind='adjustment'),0) adjustments
 from settlement_total t left join ledger_entry e on e.settlement_id=t.id group by t.id,t.shop_id,t.starts_on,t.ends_on,t.status,t.net_vnd)`;
@Injectable()
export class SharedFinance {
  constructor(@Inject(SharedDb) private readonly db: SharedDb) {}
  async summary(c: Req, q: z.infer<typeof period>): Promise<Row> {
    return this.db.run(c, async (tx) =>
      one(
        tx,
        sql`select 'VND' currency,now() as_of,min(starts_on) period_start,max(ends_on) period_end,
 coalesce(sum(gross),0) gross,coalesce(sum(fees),0) fees,coalesce(sum(refunds),0) refunds,coalesce(sum(adjustments),0) adjustments,
 coalesce(sum(net),0) net,coalesce(sum(net) filter(where status='paid'),0) paid,coalesce(sum(net) filter(where status<>'paid'),0) pending
 from ${totals} s where s.shop_id=${await shop(tx, c, "finance.read")} and ${bounds(q)}`,
      ),
    );
  }
  async list(
    c: Req,
    q: z.infer<typeof listing>,
    kind: "transactions" | "settlements" | "cases" | "payouts",
  ): Promise<Row[]> {
    return this.db.run(c, async (tx) => {
      const queries = {
        settlements: sql`select s.*,starts_on sort_time from ${totals} s`,
        transactions: sql`select e.*,s.status,e.occurred_at sort_time from ledger_entry e join settlement s on s.id=e.settlement_id`,
        cases: sql`select t.*,k.line_id,t.created_at sort_time from ticket t join cuog.ticket_context k on k.ticket_id=t.id join settlement s on s.id=t.settlement_id`,
        payouts: sql`select p.id,p.status,p.amount,p.settlement_id,a.masked_label destination,p.external_ref provider_ref,p.paid_at,p.updated_at sort_time from payout p join settlement s on p.settlement_id=s.id join payout_account a on a.id=p.destination_id`,
      };
      return rows(
        tx,
        sql`select * from (${queries[kind]} where s.shop_id=${await shop(tx, c, "finance.read")} and ${bounds(q)}) result where (${q.status ?? null}::text is null or status=${q.status ?? null}) order by sort_time desc,id limit ${q.limit} offset ${q.offset}`,
      );
    });
  }
  async detail(c: Req, id: string, kind: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "finance.read");
      const data =
        kind === "settlements"
          ? await one(
              tx,
              sql`select * from ${totals} s where id=${id} and shop_id=${s}`,
            )
          : await one(
              tx,
              sql`select p.id,p.amount,p.settlement_id,p.status,p.external_ref provider_ref,p.paid_at,a.masked_label destination from payout p join payout_account a on p.destination_id=a.id where p.id=${id} and p.shop_id=${s}`,
            );
      return {
        ...data,
        currency: "VND",
        lines: await rows(
          tx,
          sql`select * from ledger_entry where settlement_id=${data.settlement_id ?? id} and shop_id=${s} order by occurred_at,id`,
        ),
      };
    });
  }
  async create(c: Req, b: z.infer<typeof create>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      await tx.execute(
        sql`insert into settlement(id,shop_id,starts_on,ends_on,status) values(${b.id},${b.storeId},(${b.from}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date,(${b.to}::timestamptz at time zone 'Asia/Ho_Chi_Minh')::date,'open')`,
      );
      const orders = await rows(
        tx,
        sql`insert into ledger_entry(settlement_id,shop_id,order_id,kind,source_key,amount,reason)
 select s.id,o.shop_id,o.id,'sale','sale:'||o.id,o.subtotal-o.discount,'Goods after discount'
 from sales_order o join settlement s on s.shop_id=o.shop_id join payment pay on pay.order_id=o.id and pay.status='succeeded' and pay.amount=o.total
 where s.id=${b.id} and o.status='completed' and o.subtotal>o.discount and (o.completed_at at time zone 'Asia/Ho_Chi_Minh')::date>=s.starts_on
 and (o.completed_at at time zone 'Asia/Ho_Chi_Minh')::date<s.ends_on returning order_id`,
      );
      await tx.execute(sql`insert into ledger_entry(settlement_id,shop_id,order_id,kind,source_key,amount,reason)
 select l.settlement_id,l.shop_id,l.order_id,'adjustment','platform:'||l.order_id,o.discount,'Platform voucher funding'
 from ledger_entry l join sales_order o on o.id=l.order_id join voucher v on o.voucher_id=v.id where l.settlement_id=${b.id} and l.kind='sale' and v.shop_id is null and o.discount>0`);
      const refunds = await rows(
        tx,
        sql`insert into ledger_entry(settlement_id,shop_id,order_id,kind,source_key,amount,reason)
 select ${b.id},s.shop_id,r.order_id,'refund','refund:'||r.id,-r.amount,'Refund' from refund r join settlement s on s.id=${b.id}
 join ledger_entry e on e.order_id=r.order_id and e.kind='sale' and e.shop_id=s.shop_id
 where r.status='succeeded' and (r.settled_at at time zone 'Asia/Ho_Chi_Minh')::date<s.ends_on on conflict do nothing returning id`,
      );
      requireState(orders.length + refunds.length > 0);
      // A single period-wide fee cannot be attributed to multiple orders without a policy.
      if (b.fees || b.deductions) requireState(orders.length === 1);
      for (const [code, value] of [
        ["fee", b.fees],
        ["deduction", b.deductions],
      ] as const) {
        if (value)
          await tx.execute(
            sql`insert into ledger_entry(settlement_id,shop_id,order_id,kind,source_key,amount,reason) values(${b.id},${b.storeId},${orders[0]?.order_id},'fee',${code + ":" + b.id},${-value},${b.basis})`,
          );
      }
      await log(tx, c, "finance", b.id, "settlement.opened");
      return one(tx, sql`select * from ${totals} s where id=${b.id}`);
    });
  }
  async dispute(c: Req, b: z.infer<typeof dispute>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "finance.read");
      const period = await one(
        tx,
        sql`select s.* from settlement s join ledger_entry l on l.settlement_id=s.id where l.id=${b.lineId} and s.shop_id=${s} for update of s`,
      );
      requireState(period.status === "open");
      await tx.execute(
        sql`update settlement set status='disputed' where id=${period.id}`,
      );
      const row = await one(
        tx,
        sql`insert into ticket(id,requester_id,topic,detail,evidence_ref,status,settlement_id) values(${b.id},actor(),'reconciliation',${b.description},${b.evidence},'open',${period.id}) returning *`,
      );
      await tx.execute(
        sql`insert into cuog.ticket_context values(${b.id},${s},${b.lineId})`,
      );
      await log(tx, c, "finance", b.id, "dispute.opened");
      return row;
    });
  }
  async resolve(c: Req, id: string, b: z.infer<typeof resolve>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      const item = await one(
        tx,
        sql`select t.status,l.order_id,l.settlement_id,l.shop_id from ticket t join cuog.ticket_context k on k.ticket_id=t.id join ledger_entry l on k.line_id=l.id where t.id=${id} and t.requester_id<>actor() for update of t`,
      );
      requireState(item.status === "open");
      if (b.adjustment)
        await tx.execute(
          sql`insert into ledger_entry(settlement_id,shop_id,order_id,kind,source_key,amount,reason) values(${item.settlement_id},${item.shop_id},${item.order_id},'adjustment',${"case:" + id},${b.adjustment},${b.reason})`,
        );
      await tx.execute(
        sql`update settlement set status='open' where id=${item.settlement_id}`,
      );
      await log(tx, c, "finance", id, "dispute.resolved");
      return one(
        tx,
        sql`update ticket set status='closed',resolution=${b.reason},resolved_at=now() where id=${id} returning *`,
      );
    });
  }
  async approve(c: Req, id: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      const [p] = await rows(
        tx,
        sql`update settlement set status='approved',approved_at=now(),approved_by=actor(),closed_at=now() where id=${id} and status='open' returning *`,
      );
      requireState(!!p);
      await log(tx, c, "finance", id, "settlement.approved");
      return p;
    });
  }
  async payout(c: Req, id: string, b: z.infer<typeof payout>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      const [p] = await rows(
        tx,
        sql`insert into payout(id,settlement_id,shop_id,destination_id,request_key,amount,status,external_ref,provider)
 select ${b.id},s.id,s.shop_id,a.id,${b.id},s.net_vnd,'pending',${"MOCK-" + b.id},'local'
 from settlement_total s join payout_account a on a.shop_id=s.shop_id where s.id=${id} and s.status='approved' and a.verified_at is not null and a.masked_label=${"****" + b.last4}
 and (select count(*) from payout_account where shop_id=s.shop_id and verified_at is not null)=1 returning id,external_ref provider_ref,status,amount`,
      );
      requireState(!!p);
      await log(tx, c, "finance", id, "payout.initiated");
      return p;
    });
  }
  async callback(
    c: Req,
    id: string,
    b: z.infer<typeof callback>,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await operator(tx, c, "finance");
      const p = await one(
        tx,
        sql`select * from payout where id=${id} and external_ref=${b.reference} for update`,
      );
      if (
        (p.status === "succeeded" && b.result === "paid") ||
        (p.failure_code === "unknown" && b.result === "unknown")
      )
        return { duplicate: true };
      requireState(p.status === "pending");
      if (b.result === "unknown")
        await tx.execute(
          sql`update payout set failure_code='unknown' where id=${id}`,
        );
      else {
        await tx.execute(
          sql`update payout set status='succeeded',paid_at=now(),failure_code=null where id=${id}`,
        );
        await tx.execute(
          sql`update settlement set status='paid' where id=${p.settlement_id}`,
        );
      }
      await log(tx, c, "finance", id, "payout." + b.result);
      return { duplicate: false };
    });
  }
}
