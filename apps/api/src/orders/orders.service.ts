import { Inject, Injectable, BadRequestException } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Database } from "../database/database";
import { Tx, record } from "../seller/audit";
import {
  one,
  rows,
  Row,
  store,
  operator,
  requireState,
} from "../common/commerce";
import { LocalCarrier, Carrier, allows } from "./carrier";
import { filters, pack, handover, Event } from "./contracts";

type Order = Row & { id: string; status: string };
type Parcel = Order & { order_id: string; last_event: string | null };
@Injectable()
export class OrdersService {
  constructor(
    @Inject(Database) private readonly db: Database,
    @Inject(LocalCarrier) private readonly carrier: Carrier,
  ) {}
  async list(req: AuthRequest, q: z.infer<typeof filters>): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const owner = await store(tx, req);
      const [totals] = await rows(
        tx,
        sql`select count(*)::int as pending from seller_orders where store_id=${owner} and status='pending'`,
      );
      const items = await rows(
        tx,
        sql`select id,reference,status,placed_at,due_at from seller_orders where store_id=${owner}
 and (${q.status ?? null}::text is null or status=${q.status ?? null})
 and strpos(lower(reference),lower(${q.reference ?? ""}))>0
 and placed_at>=coalesce(${q.from ?? null}::timestamptz,'-infinity')
 and placed_at<coalesce(${q.to ?? null}::timestamptz,'infinity')
 order by placed_at desc,id limit ${q.limit} offset ${q.offset}`,
      );
      return { ...totals, items };
    });
  }
  private async owned(tx: Tx, req: AuthRequest, id: string): Promise<Order> {
    const s = await store(tx, req);
    return one<Order>(
      tx,
      sql`select id,status,reference,recipient,delivery_address,placed_at,due_at,payment_status,cancellation_reason from seller_orders where store_id=${s} and id=${id} for update`,
    );
  }
  async detail(req: AuthRequest, id: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const order = await this.owned(tx, req, id);
      const lines = await rows(
        tx,
        sql`select l.id,l.quantity,l.unit_price,l.sku_id,s.name from order_lines l join skus s on l.sku_id=s.id where order_id=${id}`,
      );
      return { ...order, lines };
    });
  }
  async transition(
    req: AuthRequest,
    id: string,
    next: "confirmed" | "preparing" | "completed",
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const order = await this.owned(tx, req, id);
      const before = {
        confirmed: "pending",
        preparing: "confirmed",
        completed: "delivered",
      }[next];
      requireState(order.status === before);
      await tx.execute(
        sql`update seller_orders set status=${next} where id=${id}`,
      );
      await record(
        tx,
        req,
        "order",
        id,
        "order." + next,
        { status: next },
        { status: before },
      );
      return { id, status: next };
    });
  }
  async pack(
    req: AuthRequest,
    id: string,
    input: z.infer<typeof pack>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const order = await this.owned(tx, req, id);
      await one(
        tx,
        sql`select 1 from order_lines where order_id=${id} and id=${input.lineId} and quantity=${input.quantity}`,
      );
      const [existing] = await rows(
        tx,
        sql`select * from shipments where line_id=${input.lineId}`,
      );
      if (existing) return existing;
      requireState(order.status === "preparing");
      const tracking = this.carrier.tracking(input.lineId);
      const parcel = await one<Order>(
        tx,
        sql`insert into shipments(line_id,tracking) values(${input.lineId},${tracking}) returning *`,
      );
      await record(tx, req, "shipment", parcel.id, "shipment.packed", {
        tracking,
      });
      return parcel;
    });
  }
  async shipments(req: AuthRequest, id: string): Promise<Row[]> {
    return this.db.db.transaction(async (tx) => {
      await this.owned(tx, req, id);
      return rows(
        tx,
        sql`select p.*,h.handed_at,h.receipt,h.received_by from shipments p join order_lines l on l.id=p.line_id left join handovers h on h.shipment_id=p.id where l.order_id=${id}`,
      );
    });
  }
  private async parcel(
    tx: Tx,
    req: AuthRequest,
    id: string,
    provider = false,
  ): Promise<Parcel> {
    if (provider) await operator(tx, req, "carrier");
    const ref = await one<{ order_id: string }>(
      tx,
      sql`select order_id from order_lines l join shipments p on p.line_id=l.id where p.id=${id}`,
    );
    if (provider)
      await one(
        tx,
        sql`select id from seller_orders where id=${ref.order_id} for update`,
      );
    else await this.owned(tx, req, ref.order_id);
    return one<Parcel>(
      tx,
      sql`select p.*,l.order_id from shipments p join order_lines l on p.line_id=l.id where p.id=${id}`,
    );
  }
  // Partial deliveries never complete the other parcels.
  private async refresh(tx: Tx, id: string): Promise<void> {
    await tx.execute(sql`update seller_orders set status=(select case
 when bool_or(p.status is null or p.status='packed') then 'preparing' when bool_or(p.status='failed') then 'failed'
 when bool_and(coalesce(p.status='delivered',false)) then 'delivered'
 when bool_or(p.status='returned') and bool_and(coalesce(p.status in ('returned','delivered'),false)) then 'returned'
 when bool_or(p.status in ('in_transit','delivered','returned')) then 'in_transit'
 else 'handed_over' end from order_lines l left join shipments p on p.line_id=l.id where l.order_id=${id})
 where id=${id} and status not in ('cancelled','completed')`);
  }
  async handover(
    req: AuthRequest,
    id: string,
    input: z.infer<typeof handover>,
  ): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const p = await this.parcel(tx, req, id);
      requireState(p.status === "packed");
      const [receipt] = await rows(
        tx,
        sql`insert into handovers(shipment_id,received_by,receipt) values(${id},${input.receivedBy},${input.receipt}) on conflict do nothing returning *`,
      );
      requireState(!!receipt);
      await tx.execute(
        sql`update shipments set status='handed_over',last_event=date_trunc('milliseconds',clock_timestamp()) where id=${id}`,
      );
      await this.refresh(tx, p.order_id);
      await record(tx, req, "shipment", id, "shipment.handed_over", {
        receipt: input.receipt,
      });
      return receipt;
    });
  }
  private slots(): string[] {
    const tomorrow = new Date();
    tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
    return [2, 7].map((hour) =>
      new Date(tomorrow.setUTCHours(hour, 0, 0, 0)).toISOString(),
    );
  }
  async options(req: AuthRequest, id: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const p = await this.parcel(tx, req, id);
      const available =
        this.carrier.pickup() && p.status === "packed" && !p.pickup_ref;
      return {
        available,
        slots: available ? this.slots() : [],
        fee_vnd: 0,
        pickupAt: p.pickup_at,
      };
    });
  }
  async pickup(req: AuthRequest, id: string, slot: string): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const p = await this.parcel(tx, req, id);
      requireState(
        this.carrier.pickup() &&
          p.status === "packed" &&
          (!!p.pickup_ref ||
            this.slots().includes(new Date(slot).toISOString())),
      );
      const result = await one(
        tx,
        sql`update shipments set pickup_at=coalesce(pickup_at,${slot}),pickup_ref=coalesce(pickup_ref,${"P-" + id}) where id=${id} returning pickup_ref,pickup_at,0 as fee_vnd`,
      );
      requireState(Date.parse(String(result.pickup_at)) === Date.parse(slot));
      if (!p.pickup_ref)
        await record(tx, req, "shipment", id, "pickup.booked", { slot });
      return result;
    });
  }
  async events(req: AuthRequest, id: string): Promise<Row[]> {
    return this.db.db.transaction(async (tx) => {
      await this.parcel(tx, req, id);
      return rows(
        tx,
        sql`select event_id,event_type,event_time,reason from shipment_events where shipment_id=${id} order by event_time`,
      );
    });
  }
  async receive(req: AuthRequest, id: string, input: Event): Promise<Row> {
    return this.db.db.transaction(async (tx) => {
      const parcel = await this.parcel(tx, req, id, true);
      const at = new Date(input.time);
      if (at.getTime() > Date.now()) throw new BadRequestException();
      const inserted = await rows(
        tx,
        sql`insert into shipment_events(event_id,shipment_id,event_type,event_time,operator_id,reason)
 values(${input.eventId},${id},${input.type},${at},${req.actor.userId},${input.reason ?? null}) on conflict do nothing returning event_id`,
      );
      if (!inserted.length) {
        const [same] = await rows(
          tx,
          sql`select 1 from shipment_events where event_id=${input.eventId} and shipment_id=${id} and event_type=${input.type} and event_time=${at} and reason is not distinct from ${input.reason ?? null}`,
        );
        requireState(!!same);
        return { duplicate: true };
      }
      requireState(
        allows(parcel.status, input.type) &&
          !!parcel.last_event &&
          at.getTime() > Date.parse(parcel.last_event),
      );
      await tx.execute(
        sql`update shipments set status=${input.type},last_event=${at},failure_reason=coalesce(${input.reason ?? null},failure_reason) where id=${id}`,
      );
      await this.refresh(tx, parcel.order_id);
      await record(tx, req, "shipment", id, "shipment." + input.type, {
        eventId: input.eventId,
      });
      return { duplicate: false, status: input.type };
    });
  }
}
