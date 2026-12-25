import { Injectable, Inject, ForbiddenException } from "@nestjs/common";
import {
  SharedDb,
  AuthRequest as Req,
  Row,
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
  backend,
} from "./base";
import { filters, pack, handover, Event } from "../orders/contracts";
import { LocalCarrier, allows } from "../orders/carrier";
import { hashToken } from "../auth/session.service";
const states: Record<string, string> = {
  preparing: "processing",
  in_transit: "shipping",
  handed_over: "shipping",
  failed: "failed_delivery",
};
type Order = Row & { id: string; status: string; shop_id: string };
@Injectable()
export class SharedOrders {
  constructor(
    @Inject(SharedDb) private readonly db: SharedDb,
    @Inject(LocalCarrier) private readonly carrier: LocalCarrier,
  ) {}
  async list(c: Req, q: z.infer<typeof filters>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const s = await shop(tx, c, "order.fulfill");
      const status = q.status ? (states[q.status] ?? q.status) : null;
      const count = await one(
        tx,
        sql`select count(*)::int pending from sales_order where shop_id=${s} and status='pending'`,
      );
      const items = await rows(
        tx,
        sql`select id,order_no::text as reference,status,created_at placed_at,confirm_by due_at from sales_order where shop_id=${s}
 and (${status}::text is null or status=${status}) and strpos(order_no::text,${q.reference ?? ""})>0
 and created_at>=coalesce(${q.from ?? null}::timestamptz,'-infinity') and created_at<coalesce(${q.to ?? null}::timestamptz,'infinity')
 order by created_at desc,id limit ${q.limit} offset ${q.offset}`,
      );
      return { ...count, items };
    });
  }
  private async owned(tx: Tx, c: Req, id: string): Promise<Order> {
    return one<Order>(
      tx,
      sql`select id,shop_id,order_no::text as reference,status,recipient,created_at placed_at,confirm_by due_at,handover_by,cancel_reason cancellation_reason,total,
 (select status from payment where order_id=o.id order by (status='succeeded') desc,created_at desc limit 1) payment_status
 from sales_order o where id=${id} and shop_id=${await shop(tx, c, "order.fulfill")} for update of o`,
    );
  }
  async detail(c: Req, id: string): Promise<Row> {
    return this.db.run(c, async (tx) => ({
      ...(await this.owned(tx, c, id)),
      lines: await rows(
        tx,
        sql`select id,sku_id,item_name as name,quantity,unit_price,allocated_discount from order_item where order_id=${id}`,
      ),
    }));
  }
  async transition(c: Req, id: string, next: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      await this.owned(tx, c, id);
      if (next === "completed") throw new ForbiddenException();
      const result = await one(
        tx,
        sql`select enab.order_transition(${id},${states[next] ?? next}) as status`,
      );
      await log(tx, c, "order", id, "order." + next);
      return { id, ...result };
    });
  }
  async pack(c: Req, id: string, b: z.infer<typeof pack>): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const o = await this.owned(tx, c, id);
      const key = b.requestKey ?? b.lineId;
      const [prior] = await rows(
        tx,
        sql`select s.id,s.status,s.tracking_no tracking,i.quantity,i.item_id from shipment s join cuog.package p on s.id=p.id join shipment_item i on i.shipment_id=s.id where p.request_key=${key} and s.order_id=${id}`,
      );
      if (prior) {
        requireState(
          prior.quantity === b.quantity && prior.item_id === b.lineId,
        );
        return prior;
      }
      requireState(o.status === "processing");
      const tracking = this.carrier.tracking(key);
      const parcel = await one<{ id: string }>(
        tx,
        sql`insert into shipment(order_id,carrier,tracking_no,status) values(${id},'local',${tracking},'packed') returning id,status,tracking_no tracking`,
      );
      await tx.execute(
        sql`insert into shipment_item(shipment_id,order_id,item_id,quantity) values(${parcel.id},${id},${b.lineId},${b.quantity})`,
      );
      await tx.execute(
        sql`insert into cuog.package(id,request_key) values(${parcel.id},${key})`,
      );
      await log(tx, c, "shipment", parcel.id, "shipment.packed");
      return parcel;
    });
  }
  async shipments(c: Req, id: string): Promise<Row[]> {
    return this.db.run(c, async (tx) => {
      await this.owned(tx, c, id);
      return rows(
        tx,
        sql`select s.*,s.tracking_no tracking,s.handover_ref receipt,p.received_by,(select jsonb_agg(jsonb_build_object('lineId',item_id,'quantity',quantity)) from shipment_item where shipment_id=s.id) items from shipment s left join cuog.package p on p.id=s.id where s.order_id=${id}`,
      );
    });
  }
  private async parcel(
    tx: Tx,
    c: Req,
    id: string,
    provider = false,
  ): Promise<Order & { order_id: string }> {
    if (provider) await operator(tx, c, "carrier");
    const scope = provider
      ? sql.empty()
      : sql`and o.shop_id=${await shop(tx, c, "order.fulfill")}`;
    return one(
      tx,
      sql`select s.*,o.shop_id,o.status order_status from sales_order o join shipment s on s.order_id=o.id where s.id=${id} ${scope} for update of o,s`,
    );
  }
  async handover(
    c: Req,
    id: string,
    b: z.infer<typeof handover>,
  ): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const p = await this.parcel(tx, c, id);
      requireState(
        p.status === "packed" &&
          !p.handover_ref &&
          p.order_status === "processing",
      );
      await tx.execute(
        sql`update shipment set handover_ref=${b.receipt} where id=${id}`,
      );
      await tx.execute(
        sql`update cuog.package set received_by=${b.receivedBy} where id=${id}`,
      );
      const [waiting] = await rows(
        tx,
        sql`select 1 from shipment where order_id=${p.order_id} and handover_ref is null`,
      );
      if (!waiting)
        await tx.execute(
          sql`select enab.order_transition(${p.order_id},'shipping')`,
        );
      await log(tx, c, "shipment", id, "handover.recorded");
      return { id, receipt: b.receipt, waiting: !!waiting };
    });
  }
  private slots(): string[] {
    const d = new Date();
    d.setUTCDate(d.getUTCDate() + 1);
    return [2, 7].map((hour) =>
      new Date(d.setUTCHours(hour, 0, 0, 0)).toISOString(),
    );
  }
  async options(c: Req, id: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const p = await this.parcel(tx, c, id);
      const available =
        this.carrier.pickup() &&
        !p.pickup_at &&
        p.status === "packed" &&
        !p.handover_ref;
      return {
        available,
        slots: available ? this.slots() : [],
        fee_vnd: 0,
        pickupAt: p.pickup_at,
      };
    });
  }
  async pickup(c: Req, id: string, slot: string): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const p = await this.parcel(tx, c, id);
      requireState(
        this.carrier.pickup() &&
          p.status === "packed" &&
          !p.handover_ref &&
          (p.pickup_at
            ? Date.parse(String(p.pickup_at)) === Date.parse(slot)
            : this.slots().includes(new Date(slot).toISOString())),
      );
      return one(
        tx,
        sql`update shipment set pickup_at=${slot} where id=${id} returning pickup_at,tracking_no as pickup_ref,0 fee_vnd`,
      );
    });
  }
  async events(c: Req, id: string): Promise<Row[]> {
    return this.db.run(c, async (tx) => {
      await this.parcel(tx, c, id);
      return rows(
        tx,
        sql`select event_key event_id,status event_type,occurred_at event_time,reason from shipment_event where shipment_id=${id} order by occurred_at`,
      );
    });
  }
  async receive(c: Req, id: string, b: Event): Promise<Row> {
    return this.db.run(c, async (tx) => {
      const p = await this.parcel(tx, c, id, true);
      const hash = hashToken(JSON.stringify([id, b.type, b.time, b.reason]));
      const [newEvent] = await rows(
        tx,
        sql`insert into external_event(provider,event_key,payload_hash,processed_at,event_type,correlation_id) values('local-carrier',${b.eventId},${hash},now(),${b.type},${id}) on conflict do nothing returning event_key`,
      );
      if (!newEvent) {
        const e = await one(
          tx,
          sql`select payload_hash from external_event where provider='local-carrier' and event_key=${b.eventId}`,
        );
        requireState(e.payload_hash === hash);
        return { duplicate: true };
      }
      const [last] = await rows(
        tx,
        sql`select status,occurred_at from shipment_event where shipment_id=${id} order by occurred_at desc limit 1`,
      );
      const time = Date.parse(b.time);
      requireState(
        !!p.handed_over_at &&
          time <= Date.now() &&
          time > Date.parse(String(last?.occurred_at ?? p.handed_over_at)) &&
          allows(String(last?.status ?? "handed_over"), b.type),
      );
      const status = b.type === "in_transit" ? "shipping" : b.type;
      await tx.execute(
        sql`insert into shipment_event(shipment_id,event_key,status,reason,occurred_at) values(${id},${b.eventId},${b.type},${b.reason ?? null},${b.time})`,
      );
      await tx.execute(
        sql`update shipment set status=${status},delivered_at=case when ${status}::text='delivered' then ${b.time}::timestamptz end,failure_reason=coalesce(${b.reason ?? null},failure_reason) where id=${id}`,
      );
      if (status === "failed")
        await notify(tx, p.shop_id, "shipment_failure", p.order_id, b.eventId);
      const { next } = await one(
        tx,
        sql`select case when bool_or(status in ('failed','returned')) then 'failed_delivery' when bool_and(status='delivered') then 'delivered' else 'shipping' end as next from shipment where order_id=${p.order_id}`,
      );
      await log(tx, c, "shipment", id, "shipment." + status);
      if (next !== p.order_status) {
        await backend(tx);
        await tx.execute(
          sql`select enab.order_transition(${p.order_id},${next})`,
        );
      }
      return { duplicate: false, status };
    });
  }
}
