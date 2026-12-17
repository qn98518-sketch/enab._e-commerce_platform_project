import { sql } from "drizzle-orm";
import { one, rows } from "../common/commerce";
import { Tx } from "../seller/audit";

export async function reconcileOrder(tx: Tx, orderId: string) {
  const order = await one<{ id: string; reference: string }>(
    tx,
    sql`select id,reference from seller_orders where id=${orderId}`,
  );
  const issues = await rows<{ code: string; target: string }>(
    tx,
    sql`
    with local_order as (
      select * from seller_orders where id=${order.id}
    ), lines as (
      select l.* from order_lines l join local_order o on o.id=l.order_id
    ), paid_refunds as (
      select f.id,f.amount from refunds f
      join return_requests r on r.id=f.return_id
      join lines l on l.id=r.line_id
      where f.status='paid'
    ), sale as (
      select e.*, s.store_id as settlement_store_id, s.start_at, s.end_at
      from ledger e join settlements s on s.id=e.settlement_id
      where e.kind='sale' and e.order_id=${order.id}
    ), order_periods as (
      select settlement_id from sale
      union
      select settlement_id from ledger where order_id=${order.id} and kind='refund'
    )
    select 'ORDER_NOT_COMPLETED' as code, o.id as target
      from local_order o where o.status<>'completed'
    union all
    select 'PAYMENT_PENDING', o.id
      from local_order o where o.payment_status<>'captured'
    union all
    select 'PAYMENT_REFERENCE_MISMATCH', o.id
      from local_order o left join local_payment_captures p on p.order_id=o.id
      where o.payment_status='captured' and (p.event_id is null or p.amount<>o.captured or p.order_reference<>o.reference)
    union all
    select 'ORDER_TOTAL_MISMATCH', o.id
      from local_order o where o.payment_status='captured'
      and o.captured<>coalesce((select sum(unit_price * quantity) from lines),0)
    union all
    select 'SHIPMENT_NOT_DELIVERED', l.id
      from local_order o cross join lines l left join shipments sh on sh.line_id=l.id
      where o.status='completed' and sh.status is distinct from 'delivered'
    union all
    select 'SALE_LEDGER_MISMATCH', o.id
      from local_order o left join sale e on e.order_id=o.id
      where o.status='completed' and o.payment_status='captured'
        and (e.id is null or e.amount<>o.captured or e.settlement_store_id<>o.store_id
          or not (o.placed_at>=e.start_at and o.placed_at<e.end_at))
    union all
    select 'REFUND_LEDGER_MISMATCH', f.id
      from paid_refunds f left join ledger e on e.id=f.id and e.kind='refund'
      where e.id is null or e.amount<>-f.amount or e.order_id is distinct from ${order.id}::uuid
    union all
    select 'REFUND_REFERENCE_MISMATCH', e.id
      from ledger e left join paid_refunds f on f.id=e.id
      where e.order_id=${order.id} and e.kind='refund' and f.id is null
    union all
    select 'PAYOUT_LEDGER_MISMATCH', p.id
      from order_periods r join settlement_totals s on s.id=r.settlement_id
      join payouts p on p.settlement_id=s.id
      where p.amount<>s.net or ((p.status='paid')<>(s.status='paid'))
    union all
    select 'PAYOUT_NOT_RECONCILED', s.id
      from order_periods r join settlements s on s.id=r.settlement_id
      left join payouts p on p.settlement_id=s.id
      where p.status is distinct from 'paid'
    order by code,target
  `,
  );
  const references = await rows<{
    kind: string;
    id: string;
    reference: string;
  }>(
    tx,
    sql`
    select 'payment' as kind,event_id as id,provider_reference as reference
      from local_payment_captures where order_id=${order.id}
    union all
    select 'shipment',s.id,s.tracking
      from shipments s join order_lines l on l.id=s.line_id where l.order_id=${order.id}
    union all
    select 'refund',f.id,f.return_id::text
      from refunds f join return_requests r on r.id=f.return_id
      join order_lines l on l.id=r.line_id where l.order_id=${order.id}
    union all
    select distinct 'payout',p.id,p.provider_ref
      from payouts p join ledger l on l.settlement_id=p.settlement_id where l.order_id=${order.id}
    order by kind,id
  `,
  );
  return { order, references, issues, readyToClose: issues.length === 0 };
}
