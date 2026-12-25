import { Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { Database } from "../database/database";
import { AuthRequest } from "../auth/auth.guard";
import {
  Row,
  one,
  rows,
  operator,
  store,
  requireState,
} from "../common/commerce";
import { reconcileOrder } from "../settlement/reconcile";
import { record, Tx } from "../seller/audit";
import {
  period,
  listing,
  create,
  dispute,
  resolve,
  payout,
  callback,
} from "./contracts";
type Period = z.infer<typeof period>;
type List = z.infer<typeof listing>;
type State = { id: string; status: string };
export function inPeriod(q: Period) {
  return sql`s.start_at>=coalesce(${q.from ?? null}::timestamptz,'-infinity') and s.end_at<=coalesce(${q.to ?? null}::timestamptz,'infinity')`;
}
// A payout cannot exist yet during preflight. All other differences block it.
async function checkPeriod(tx: Tx, id: string) {
  const orders = await rows<{ id: string }>(
    tx,
    sql`select o.id from seller_orders o
    join ledger l on l.order_id=o.id where l.settlement_id=${id} and l.kind='sale'
    order by o.id for update of o`,
  );
  requireState(orders.length > 0);
  for (const order of orders) {
    const report = await reconcileOrder(tx, order.id);
    requireState(
      report.issues.every((issue) => issue.code === "PAYOUT_NOT_RECONCILED"),
    );
  }
}

@Injectable()
export class FinanceService {
  constructor(@Inject(Database) private readonly db: Database) {}
  async summary(req: AuthRequest, q: Period): Promise<Row> {
    return this.db.db.transaction(async (tx) =>
      one(
        tx,
        sql`select 'VND' currency,now() as_of,min(s.start_at) period_start,max(s.end_at) period_end,
 coalesce(sum(gross),0) gross,coalesce(sum(fees),0) fees,coalesce(sum(deductions),0) deductions,coalesce(sum(refunds),0) refunds,
 coalesce(sum(adjustments),0) adjustments,coalesce(sum(net),0) net,coalesce(sum(net) filter(where status='paid'),0) paid,
 coalesce(sum(net) filter(where status!='paid'),0) pending from settlement_totals s where s.store_id=${await store(tx, req)} and ${inPeriod(q)}`,
      ),
    );
  }
  async list(
    req: AuthRequest,
    q: List,
    kind: "settlements" | "payouts" | "cases" | "transactions",
    id?: string,
  ): Promise<Row[]> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      const queries = {
        settlements: sql`select s.*,s.id row_id,s.status state from settlement_totals s`,
        payouts: sql`select p.id,p.amount,p.status,p.created_at,p.completed_at,p.provider_ref,'****'||p.destination_last4 destination,p.settlement_id,s.currency,p.id row_id,p.status state from payouts p join settlements s on s.id=p.settlement_id`,
        cases: sql`select c.*,c.id row_id,c.status state from cases c join ledger l on c.line_id=l.id join settlements s on s.id=l.settlement_id`,
        transactions: sql`select l.*,l.id row_id,s.status state from ledger l join settlements s on s.id=l.settlement_id`,
      };
      return rows(
        tx,
        sql`select * from (${queries[kind]} where s.store_id=${s} and ${inPeriod(q)}) x where (${q.status ?? null}::text is null or state=${q.status ?? null}) ${id ? sql`and row_id=${id}` : sql.empty()} order by created_at desc,row_id limit ${q.limit} offset ${q.offset}`,
      );
    });
  }
  async detail(
    req: AuthRequest,
    id: string,
    kind: "settlements" | "payouts",
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const s = await store(tx, req);
      const data =
        kind === "settlements"
          ? await one(
              tx,
              sql`select * from settlement_totals where store_id=${s} and id=${id}`,
            )
          : await one(
              tx,
              sql`select p.id,p.settlement_id,p.amount,p.status,p.provider_ref,p.created_at,p.completed_at,'****'||p.destination_last4 destination,s.currency from payouts p join settlements s on s.id=p.settlement_id where s.store_id=${s} and p.id=${id}`,
            );
      const lines = await rows(
        tx,
        sql`select * from ledger where settlement_id=${data.settlement_id ?? id} order by created_at,id`,
      );
      return { ...data, lines };
    });
  }
  async create(req: AuthRequest, b: z.infer<typeof create>): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      await tx.execute(
        sql`select pg_advisory_xact_lock(hashtext(${b.storeId}))`,
      );
      const [existing] = await rows(
        tx,
        sql`select id from settlements where store_id=${b.storeId} and start_at<${b.to} and end_at>${b.from}`,
      );
      requireState(!existing);
      await one(
        tx,
        sql`select 1 from memberships where store_id=${b.storeId} and role='owner'`,
      );
      const [created] = await rows(
        tx,
        sql`insert into settlements(id,store_id,start_at,end_at,status) values(${b.id},${b.storeId},${b.from},${b.to},'matched') on conflict do nothing returning id`,
      );
      requireState(!!created);
      const sales = await rows(
        tx,
        sql`insert into ledger(id,settlement_id,order_id,kind,amount,reason)
 select gen_random_uuid(),${b.id},id,'sale',captured,reference from seller_orders where store_id=${b.storeId} and payment_status='captured' and status='completed' and captured>0 and placed_at>=${b.from} and placed_at<${b.to} returning id`,
      );
      requireState(sales.length > 0);
      await tx.execute(sql`insert into ledger(id,settlement_id,order_id,kind,amount,reason)
 select f.id,${b.id},l.order_id,'refund',-f.amount,'Paid refund' from refunds f join return_requests r on r.id=f.return_id join order_lines l on l.id=r.line_id join ledger sale on sale.order_id=l.order_id and sale.kind='sale' where l.store_id=${b.storeId} and f.status='paid' on conflict do nothing`);
      for (const [kind, amount] of [
        ["fee", b.fees],
        ["deduction", b.deductions],
      ] as const) {
        if (amount)
          await tx.execute(
            sql`insert into ledger values(gen_random_uuid(),${b.id},null,${kind},${-amount},${b.basis})`,
          );
      }
      await checkPeriod(tx, b.id);
      await record(tx, req, "finance", b.id, "settlement.created");
      return one(tx, sql`select * from settlement_totals where id=${b.id}`);
    });
  }
  private async lock(tx: Tx, id: string): Promise<State> {
    return one<State>(
      tx,
      sql`select id,status from settlements where id=${id} for update`,
    );
  }
  async dispute(req: AuthRequest, b: z.infer<typeof dispute>): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const line = await one<{ id: string }>(
        tx,
        sql`select s.id from ledger l join settlements s on s.id=l.settlement_id where l.id=${b.lineId} and s.store_id=${await store(tx, req)}`,
      );
      const period = await this.lock(tx, line.id);
      requireState(period.status === "matched");
      const [created] = await rows(
        tx,
        sql`insert into cases(id,line_id,actor_id,description,evidence) select ${b.id},${b.lineId},${req.actor.userId},${b.description},${b.evidence} where not exists(select 1 from payouts where settlement_id=${line.id}) on conflict do nothing returning *`,
      );
      requireState(!!created);
      await tx.execute(
        sql`update settlements set status='held',hold_reason='Reconciliation requested' where id=${line.id}`,
      );
      await record(tx, req, "finance", b.id, "case.opened");
      return created;
    });
  }
  async resolve(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof resolve>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      const item = await one<{ settlement_id: string }>(
        tx,
        sql`select l.settlement_id from cases c join ledger l on l.id=c.line_id where c.id=${id} and c.actor_id!=${req.actor.userId}`,
      );
      const s = await this.lock(tx, item.settlement_id);
      requireState(s.status === "held");
      const [resolved] = await rows(
        tx,
        sql`update cases set status=${b.adjustment ? "approved" : "rejected"},resolved_by=${req.actor.userId},reason=${b.reason} where id=${id} and status='open' returning *`,
      );
      requireState(!!resolved);
      if (b.adjustment)
        await tx.execute(
          sql`insert into ledger values(gen_random_uuid(),${s.id},null,'adjustment',${b.adjustment},${b.reason})`,
        );
      await tx.execute(
        sql`update settlements set status='matched',hold_reason=null where id=${s.id}`,
      );
      await checkPeriod(tx, s.id);
      await record(
        tx,
        req,
        "finance",
        id,
        "case.resolved",
        { adjustment: b.adjustment },
        undefined,
        b.reason,
      );
      return resolved;
    });
  }
  async payout(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof payout>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      const s = await this.lock(tx, id);
      const [existing] = await rows(
        tx,
        sql`select id,provider_ref,status,amount,settlement_id,destination_last4 from payouts where id=${b.id}`,
      );
      if (existing) {
        requireState(
          existing.settlement_id === id.toLowerCase() &&
            existing.destination_last4 === b.last4,
        );
        return {
          id: existing.id,
          provider_ref: existing.provider_ref,
          status: existing.status,
          amount: existing.amount,
        };
      }
      requireState(s.status === "matched");
      await checkPeriod(tx, id);
      const [payment] = await rows(
        tx,
        sql`insert into payouts(id,settlement_id,amount,provider_ref,destination_last4)
 select ${b.id},id,net,${"MOCK-" + b.id},${b.last4} from settlement_totals where id=${id} and net>0 on conflict do nothing returning id,provider_ref,status,amount`,
      );
      requireState(!!payment);
      await record(tx, req, "finance", b.id, "payout.initiated");
      return payment;
    });
  }
  async callback(
    req: AuthRequest,
    id: string,
    b: z.infer<typeof callback>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      const p = await one<State & { settlement_id: string }>(
        tx,
        sql`select * from payouts where id=${id} and provider_ref=${b.reference} for update`,
      );
      if (p.status === b.result) return { duplicate: true };
      requireState(p.status !== "paid");
      await tx.execute(
        sql`update payouts set status=${b.result},completed_at=case when ${b.result}::text='paid' then now() end where id=${id}`,
      );
      if (b.result === "paid") {
        await tx.execute(
          sql`update settlements set status='paid' where id=${p.settlement_id}`,
        );
        // Validate both tentative paid states together. Any mismatch rolls back both.
        await checkPeriod(tx, p.settlement_id);
      }
      await record(tx, req, "finance", id, "payout." + b.result);
      return { duplicate: false };
    });
  }
}
