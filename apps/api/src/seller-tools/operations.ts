import { ConflictException, ForbiddenException } from "@nestjs/common";
import { z } from "zod";
import { validate } from "../account";
import { WorkspaceContext } from "../workspace/context";

import { b2bOfferInput, b2bQuoteInput } from "@enab/shared/b2b";
import { portalCommand } from "../admin/command";
const stock = "stock.manage",
  orders = "order.fulfill",
  finance = "finance.read",
  listing = "listing.submit",
  inbox = "inbox.reply";
const movements = `select e.occurred_at as time,k.code,e.action,e.stock_delta,e.held_delta,
k.stock-coalesce(sum(e.stock_delta) over(partition by k.id order by e.occurred_at desc,e.id desc rows between unbounded preceding and 1 preceding),0) as balance,
o.order_no,e.reason from enab.inventory_event e join enab.sku k on e.sku_id=k.id
left join enab.order_item i on i.id=e.item_id and i.shop_id=k.shop_id left join enab.sales_order o on o.id=i.order_id and o.shop_id=k.shop_id
where k.shop_id=$1 order by e.occurred_at desc,e.id desc`;
const fromShip =
  " from enab.shipment s join enab.sales_order o on o.id=s.order_id ";
const bOrder = `select b.id as reference,k.code,b.quantity,b.status,q.delivery_at,b.total,b.created_at
from enab.b2b_order b join enab.sku k on k.id=b.sku_id and k.shop_id=b.shop_id
join enab.b2b_quote q on q.id=b.quote_id and q.shop_id=b.shop_id where b.shop_id=$1 `;
const rights = ` from enab.b2b_grant g join enab.b2b_policy p on p.id=g.policy_id where g.shop_id=$1 `;
const active =
  " and g.status in ('active','pilot') and g.expires_at>now() and p.status='active' ";
const grants = `select g.capability,g.status,p.title as policy,p.status as policy_status,g.expires_at,
(array(select code from enab.sku where shop_id=g.shop_id and id=any(g.sku_ids) order by code)) as skus`;
const gates = `select a.capability,a.status,a.gates->'identity'->>'result' as identity,a.gates->'performance'->>'result' as performance,a.gates->'capacity'->>'result' as capacity_gate,a.gates->'commitment'->>'result' as commitment,a.updated_at from enab.b2b_assessment a where a.shop_id=$1 order by a.created_at desc,a.id`;
const offers = ` from enab.b2b_offer f join enab.sku k on k.id=f.sku_id and k.shop_id=f.shop_id join enab.b2b_grant g on f.grant_id=g.id and g.shop_id=f.shop_id join enab.b2b_policy p on p.id=g.policy_id where f.shop_id=$1 `;
const ledger = `select l.occurred_at as time,o.order_no,l.kind,l.amount,l.reason,l.settlement_id as period from enab.ledger_entry l left join enab.sales_order o on o.id=l.order_id and o.shop_id=l.shop_id where l.shop_id=$1 `;
const schedule = `select b.id as reference,k.code,b.quantity,q.delivery_at,b.status from enab.b2b_order b join enab.b2b_quote q on b.quote_id=q.id and q.shop_id=b.shop_id join enab.sku k on k.id=b.sku_id and k.shop_id=b.shop_id where b.shop_id=$1 and b.status in ('confirmed','producing') order by q.delivery_at,b.id`;
const catalog = `select k.id as _sku,k.product_id as _product,k.code,c.title,k.stock,k.held,c.available,k.capacity,k.capacity_period_days,k.lead_days,
coalesce(v.used,0) as committed from enab.sku k join enab.catalog c on c.id=k.id and c.shop_id=k.shop_id
left join lateral (select sum(b.quantity) as used from enab.b2b_order b join enab.b2b_quote q on b.quote_id=q.id and q.shop_id=b.shop_id where b.sku_id=k.id and b.shop_id=k.shop_id and b.status not in ('cancelled','unpaid') and (q.delivery_at at time zone 'Asia/Ho_Chi_Minh')::date >= $3::date and (q.delivery_at at time zone 'Asia/Ho_Chi_Minh')::date < $3::date + coalesce(k.capacity_period_days,1)) v on true
where k.shop_id=$1 order by c.available,k.code,k.id`;

// Every report is scoped on the server. No client-supplied SQL identifiers or filters.
export const reports: Record<string, readonly [string, string]> = {
  stock: [stock, catalog],
  history: [stock, movements],
  plans: [orders, schedule],
  events: [
    orders,
    `select e.occurred_at as time,o.order_no,e.status,e.reason,o.id as _order from enab.order_event e join enab.sales_order o on o.id=e.order_id where o.shop_id=$1 order by e.occurred_at desc,e.id`,
  ],
  exceptions: [
    orders,
    `select o.order_no,o.status,o.cancel_reason,s.tracking_no,s.status as shipping,s.failure_reason,o.updated_at,o.id as _order from enab.sales_order o left join enab.shipment s on s.order_id=o.id where o.shop_id=$1 and (o.status in ('cancelled','failed_delivery') or s.status in ('failed','returned')) order by o.updated_at desc,o.id,s.id`,
  ],
  b2b: [orders, bOrder + "order by b.created_at desc,b.id"],
  production: [
    orders,
    bOrder +
      "and b.status in ('confirmed','producing') order by q.delivery_at,b.id",
  ],
  acceptance: [
    orders,
    bOrder +
      "and b.status in ('handed_over','delivered','completed','disputed') order by q.delivery_at desc,b.id",
  ],
  shipments: [
    orders,
    "select o.order_no,s.tracking_no,s.carrier,s.status,s.pickup_at,s.estimated_at,o.id as _order" +
      fromShip +
      "where o.shop_id=$1 order by s.updated_at desc,s.id",
  ],
  tracking: [
    orders,
    "select o.order_no,s.tracking_no,s.carrier,s.status,s.handed_over_at,s.estimated_at,s.delivered_at,s.failure_reason,o.id as _order" +
      fromShip +
      "where o.shop_id=$1 order by s.updated_at desc,s.id",
  ],
  packages: [
    orders,
    `select o.order_no,s.tracking_no,s.id as parcel,e.occurred_at as time,coalesce(e.status,s.status) as status,e.reason,o.id as _order ` +
      fromShip +
      "left join enab.shipment_event e on e.shipment_id=s.id where o.shop_id=$1 order by coalesce(e.occurred_at,s.updated_at) desc,s.id,e.id",
  ],
  inbox: [
    inbox,
    `select v.id as _chat,v.updated_at,o.order_no,k.code,(select count(*) from enab.message m where m.conversation_id=v.id and m.sender_id=v.buyer_id and m.sequence>v.shop_read_sequence) as unread from enab.conversation v left join enab.sales_order o on o.id=v.order_id and o.shop_id=v.shop_id left join enab.sku k on k.id=v.sku_id and k.shop_id=v.shop_id where v.shop_id=$1 and v.buyer_id<>$2 order by v.updated_at desc,v.id`,
  ],
  refunds: [
    "return.respond",
    `select o.order_no,r.amount,r.status,r.created_at,r.settled_at from enab.refund r join enab.sales_order o on o.id=r.order_id where o.shop_id=$1 and o.buyer_id<>$2 order by r.created_at desc,r.id`,
  ],
  payouts: [
    finance,
    `select s.starts_on,s.ends_on,p.amount,p.status,p.paid_at,p.updated_at from enab.payout p join enab.settlement s on s.id=p.settlement_id and s.shop_id=p.shop_id where p.shop_id=$1 order by p.updated_at desc,p.id`,
  ],
  revenue: [
    finance,
    ledger + "and l.kind='sale' order by l.occurred_at desc,l.id",
  ],
  fees: [
    finance,
    ledger + "and l.kind<>'sale' order by l.occurred_at desc,l.id",
  ],
  productStats: [
    finance,
    `select i.sku_code_snapshot as code,i.item_name as title,count(distinct o.id) as orders,sum(i.quantity) as quantity,sum(i.line_total-coalesce(i.allocated_discount,0)) as amount from enab.order_item i join enab.sales_order o on i.order_id=o.id and o.shop_id=i.shop_id where o.shop_id=$1 and o.status='completed' and o.completed_at>=now()-interval '30 days' group by i.sku_id,i.sku_code_snapshot,i.item_name order by amount desc,i.sku_id,i.item_name,i.sku_code_snapshot`,
  ],
  grants: [listing, grants + rights + "order by g.created_at desc,g.id"],
  pilot: [listing, grants + rights + active + "order by g.expires_at,g.id"],
  governance: [
    listing,
    "select g.capability,g.status,g.expires_at,g.reason" +
      rights +
      "and (g.status not in ('active','pilot') or g.expires_at<now()+interval '30 days' or p.status<>'active') order by g.expires_at desc,g.id",
  ],
  review: [
    listing,
    "select capability,created_at,status,revision,updated_at from enab.b2b_assessment where shop_id=$1 order by created_at desc,id",
  ],
  qualification: [listing, gates],
  commitments: [
    listing,
    `select a.capability,a.data->>'moq' as moq,a.data->>'maxLot' as max_lot,a.data->>'capacity' as capacity,a.data->>'leadDays' as lead_days,a.status,g.expires_at from enab.b2b_assessment a left join enab.b2b_grant g on g.assessment_id=a.id and g.shop_id=a.shop_id where a.shop_id=$1 order by a.created_at desc,a.id,g.id`,
  ],
  offers: [
    listing,
    "select k.code,f.price,f.moq,f.max_lot,f.lead_days,f.status,f.updated_at" +
      offers +
      "order by f.updated_at desc,f.id",
  ],
  eligible: [
    listing,
    `select g.id as _grant,k.id as _sku,k.code,g.capability,g.expires_at from enab.b2b_grant g join enab.b2b_policy p on p.id=g.policy_id join enab.sku k on k.shop_id=g.shop_id and k.id=any(g.sku_ids) and k.active where g.shop_id=$1 ` +
      active +
      "order by k.code,g.id,k.id",
  ],
  rfq: [
    listing,
    `select r.id as _rfq,f.id as _offer,r.title,k.code,r.quantity,r.deadline,f.price,f.lead_days from enab.b2b_rfq r join enab.b2b_offer f on f.sku_id=r.sku_id join enab.sku k on k.id=f.sku_id and k.shop_id=f.shop_id join enab.b2b_grant g on f.grant_id=g.id and g.shop_id=f.shop_id join enab.b2b_policy p on p.id=g.policy_id where f.shop_id=$1 and k.active and k.id=any(g.sku_ids) and r.buyer_id<>$2 and r.status='open' and r.deadline>now() and f.status='approved' and r.quantity between f.moq and f.max_lot ` +
      active +
      "order by r.deadline,r.id,f.id",
  ],
  quotes: [
    listing,
    `select r.title,q.version,q.quantity,q.unit_price,q.shipping as shipping_fee,q.total,q.status,q.expires_at,q.delivery_at from enab.b2b_quote q left join enab.b2b_rfq r on q.rfq_id=r.id where q.shop_id=$1 order by q.created_at desc,q.id`,
  ],
  performance: [
    orders,
    `select k.code,count(*) as orders,count(*) filter(where b.status='completed') as completed,count(*) filter(where b.status='cancelled') as cancelled,count(*) filter(where b.status='disputed') as disputed from enab.b2b_order b join enab.sku k on b.sku_id=k.id and k.shop_id=b.shop_id where b.shop_id=$1 and b.created_at>=now()-interval '90 days' group by k.code order by k.code`,
  ],
  handoff: [
    listing,
    "select k.code,f.price,f.moq,f.max_lot,f.lead_days,g.expires_at" +
      offers +
      active +
      "and f.status='approved' and k.active and k.id=any(g.sku_ids) order by k.code,f.id",
  ],
  audit: [
    "shop.edit",
    "select created_at,entity_type,action,result from enab.audit_event where shop_id=$1 and actor_id=$2 order by created_at desc,id",
  ],
  permissions: [
    "shop.edit",
    `select permission,enab.has_permission($2,permission,$1) as allowed from unnest(array['catalog.edit','stock.manage','listing.submit','order.fulfill','return.respond','finance.read','expense.manage','voucher.shop','inbox.reply','shop.edit']) permission order by permission`,
  ],
  supporters: [
    "catalog.edit",
    `select l.title,d.status,d.can_edit,d.invited_at,d.expires_at,d.revoked_at from enab.draft_grant d join enab.listing l on l.id=d.listing_id join enab.product p on p.id=l.product_id where p.shop_id=$1 and d.invited_by=$2 order by d.invited_at desc,d.id`,
  ],
};
const reportInput = z
  .object({
    shopId: z.uuid(),
    view: z.string().max(40),
    offset: z.coerce.number().int().min(0).max(1000000).default(0),
    start: z.iso.date().optional(),
    search: z.string().trim().max(90).default(""),
    low: z.enum(["0", "1"]).default("0"),
  })
  .strict();
export function operations(ctx: WorkspaceContext, actor: string, raw: unknown) {
  const q = validate(reportInput, raw);
  if (!Object.hasOwn(reports, q.view)) throw new ForbiddenException();
  const [permission, query] = reports[q.view];
  return ctx.tx(actor, async (c) => {
    const shop = await ctx.shop(c, actor, q.shopId, permission);
    if (
      ["plans", "production", "acceptance", "performance", "b2b"].includes(
        q.view,
      )
    )
      await ctx.require(c, actor, listing, q.shopId);
    const size = 50;
    const params = [
      shop.id,
      actor,
      q.start ??
        new Date().toLocaleDateString("sv-SE", {
          timeZone: "Asia/Ho_Chi_Minh",
        }),
      q.search,
      size + 1,
      q.offset,
    ];
    const low =
      q.view === "stock" && q.low === "1" ? "and data.available<10" : "";
    const result = await c.query(
      `with scope as (select $1::uuid,$2::uuid,$3::date)
 select data.* from (${query}) data where ($4::text='' or position(lower($4) in lower(row_to_json(data)::text))>0) ${low} limit $5 offset $6`,
      params,
    );
    return {
      items: result.rows.slice(0, size),
      hasMore: result.rows.length > size,
    };
  });
}

const command = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("offer"),
      shopId: z.uuid(),
      data: b2bOfferInput,
    })
    .strict(),
  z
    .object({
      action: z.literal("quote"),
      shopId: z.uuid(),
      data: b2bQuoteInput,
    })
    .strict(),
  z
    .object({
      action: z.literal("production"),
      shopId: z.uuid(),
      data: z
        .object({
          requestKey: z.uuid(),
          orderId: z.uuid(),
          next: z.enum(["producing", "handed_over"]),
        })
        .strict(),
    })
    .strict(),
]);
export function submitOperation(
  ctx: WorkspaceContext,
  actor: string,
  raw: unknown,
) {
  const b = validate(command, raw);
  return ctx.tx(actor, async (c) => {
    const shop = await ctx.shop(c, actor, b.shopId, listing, true);
    if (b.action === "production") await ctx.require(c, actor, orders, shop.id);
    return portalCommand(
      c,
      "b2b_command",
      actor,
      b.data.requestKey,
      b,
      async () => {
        let id: string | undefined;
        if (b.action === "offer") {
          const d = b.data;
          id = (
            await c.query(
              `insert into enab.b2b_offer(grant_id,shop_id,sku_id,price,moq,max_lot,lead_days,submitted_by)
 select g.id,g.shop_id,k.id,$4,$5,$6,$7,$8 from enab.b2b_grant g join enab.b2b_policy p on p.id=g.policy_id
 join enab.sku k on k.shop_id=g.shop_id and k.id=any(g.sku_ids) and k.active
 where g.shop_id=$1 and g.id=$2 and k.id=$3 ` +
                active +
                ` and not exists(select from enab.b2b_offer f where f.grant_id=g.id and f.sku_id=k.id and f.status='submitted') returning id`,
              [
                shop.id,
                d.grantId,
                d.skuId,
                d.price,
                d.moq,
                d.maxLot,
                d.leadDays,
                actor,
              ],
            )
          ).rows[0]?.id;
        } else if (b.action === "production") {
          const d = b.data;
          id = (
            await c.query(
              "update enab.b2b_order set status=$3 where shop_id=$1 and id=$2 and status=$4 and buyer_id<>$5 returning id",
              [
                shop.id,
                d.orderId,
                d.next,
                d.next === "producing" ? "confirmed" : "producing",
                actor,
              ],
            )
          ).rows[0]?.id;
        } else {
          const d = b.data;
          if (
            Date.parse(d.expiresAt) >=
            Math.min(Date.parse(d.deliveryAt), Date.parse(d.paymentDueAt))
          )
            throw new ConflictException(
              "Hạn báo giá phải trước hạn thanh toán và ngày giao.",
            );
          const last = (
            await c.query(
              "select id,status,version from enab.b2b_quote where shop_id=$1 and rfq_id=$2 order by version desc limit 1 for update",
              [shop.id, d.rfqId],
            )
          ).rows[0];
          if (last && last.status !== "revision_requested")
            throw new ConflictException(
              "Chỉ gửi lại khi bên mua yêu cầu điều chỉnh.",
            );
          id = (
            await c.query(
              `insert into enab.b2b_quote(shop_id,rfq_id,offer_id,quantity,version,unit_price,shipping,expires_at,delivery_at,payment_due_at,terms,submitted_by)
 select f.shop_id,r.id,f.id,r.quantity,$4,$5,$6,$7,$8,$9,$10,$11 from enab.b2b_rfq r join enab.b2b_offer f on f.sku_id=r.sku_id
 join enab.sku k on k.id=f.sku_id and k.shop_id=f.shop_id join enab.b2b_grant g on g.id=f.grant_id and g.shop_id=f.shop_id join enab.b2b_policy p on p.id=g.policy_id
 where f.shop_id=$1 and r.id=$2 and f.id=$3 and f.status='approved' and k.active and k.id=any(g.sku_ids) and r.quantity between f.moq and f.max_lot
 and r.status='open' and r.buyer_id<>$11 and r.deadline>now() and $7::timestamptz>now() and $7::timestamptz<=g.expires_at and $8::timestamptz>=now()+f.lead_days*interval '1 day' ` +
                active +
                " returning id",
              [
                shop.id,
                d.rfqId,
                d.offerId,
                (last?.version ?? 0) + 1,
                d.unitPrice,
                d.shipping,
                d.expiresAt,
                d.deliveryAt,
                d.paymentDueAt,
                d.terms,
                actor,
              ],
            )
          ).rows[0]?.id;
          if (id && last)
            await c.query(
              "update enab.b2b_quote set status='superseded' where id=$1 and shop_id=$2",
              [last.id, shop.id],
            );
        }
        if (!id)
          throw new ConflictException(
            "Kiểm tra trạng thái, thời hạn, quyền cung ứng và hồ sơ đã gửi.",
          );
        await ctx.audit(c, actor, "b2b", id, "b2b." + b.action, {}, shop.id);
        return { id };
      },
    );
  });
}
