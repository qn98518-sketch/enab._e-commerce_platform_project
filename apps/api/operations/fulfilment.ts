import type { Source } from "./sources";
export const fulfilment: Record<string, Source> = {
  orders: {
    sql: `select id,buyer_id,shop_name_snapshot,total,method,case status when 'pending' then 'Chờ xác nhận' when 'confirmed' then 'Đã xác nhận' when 'processing' then 'Đã đóng gói' when 'shipping' then 'Đang giao' when 'delivered' then 'Đã giao' when 'completed' then 'Hoàn tất' when 'cancelled' then 'Đã hủy' else status end,xmin::text as rev from enab.sales_order`,
    commands: Object.fromEntries(
      [
        ["seller-confirm", "confirmed", "pending"],
        ["pack", "processing", "confirmed"],
        ["cancel", "cancelled", "pending','confirmed','processing"],
        ["complete", "completed", "delivered"],
      ].map(([key, next, from]) => [
        key,
        `with target as materialized (select id from enab.sales_order where id=$1 and xmin::text=$2 and status in ('${from}') for update) select enab.order_transition(id,'${next}',$3) from target`,
      ]),
    ),
  },
  "order-items": {
    sql: "select i.id,i.order_id,i.sku_code_snapshot,i.quantity,i.unit_price,i.allocated_discount,o.status from enab.order_item i join enab.sales_order o on o.id=i.order_id",
  },
  "order-timeline": {
    sql: "select id,order_id,reason,actor_id,status from enab.order_event order by occurred_at desc",
  },
  "order-exceptions": {
    sql: "select id,order_no,cancel_reason,shop_id,confirm_by,status from enab.sales_order where status in ('failed_delivery','cancelled') or (status='pending' and confirm_by<now())",
  },
  shipments: {
    sql: "select id,order_id,carrier,updated_at,estimated_at,status from enab.shipment",
  },
  fulfillment: {
    sql: "select o.id,o.shop_id,o.buyer_id,o.method,string_agg(s.tracking_no,', '),o.status from enab.sales_order o left join enab.shipment s on s.order_id=o.id group by o.id",
  },
  returns: {
    sql: "select r.id,r.order_id,r.reason,i.unit_price*r.quantity,r.evidence_ref is not null,case r.status when 'opened' then 'Chờ xử lý' when 'reviewing' then 'Đang xử lý' when 'received' then 'Đã nhận hàng hoàn' else r.status end,r.xmin::text as rev from enab.return_case r join enab.order_item i on i.id=r.item_id",
    commands: {
      assign:
        "update enab.return_case set status='reviewing' where id=$1 and xmin::text=$2 and status='opened'",
      reject:
        "update enab.return_case set status='rejected',decision_reason=$3,decision_by=$4,decision_at=now() where id=$1 and xmin::text=$2 and status in ('opened','reviewing')",
    },
  },
  disputes: {
    sql: "select id,order_id,reason,detail,buyer_id,status from enab.return_case where status='disputed'",
  },
  tickets: {
    sql: "select id,requester_id,topic,assigned_to,case status when 'open' then 'Chờ xử lý' when 'processing' then 'Đang xử lý' when 'needs_info' then 'Chờ phản hồi' else 'Đã xử lý' end,xmin::text as rev from enab.ticket",
    commands: {
      assign:
        "update enab.ticket set status='processing',assigned_to=$4 where id=$1 and xmin::text=$2 and status='open' and length($3)>0",
      resolve:
        "update enab.ticket set status='closed',resolved_at=now(),resolution=$3 where id=$1 and xmin::text=$2 and status in ('open','processing')",
      reopen:
        "update enab.ticket set status='processing',resolved_at=null,resolution=null where id=$1 and xmin::text=$2 and status in ('closed','needs_info')",
      reply:
        "with changed as (update enab.ticket set status='needs_info' where id=$1 and xmin::text=$2 and status in ('open','processing') returning id) insert into enab.ticket_reply(ticket_id,author_id,body) select id,$4,$3 from changed",
      escalate:
        "update enab.ticket set priority='urgent',status='processing' where id=$1 and xmin::text=$2 and status in ('needs_info','processing')",
    },
  },
  "support-messages": {
    sql: "select r.id,r.ticket_id,r.author_id,r.body,r.created_at,t.status from enab.ticket_reply r join enab.ticket t on t.id=r.ticket_id",
  },
  assisted: {
    sql: "select id,invited_by,listing_id,expires_at,status from enab.draft_grant",
  },
  "delegation-log": {
    sql: "select id,listing_id,closed_reason,helper_id,status from enab.draft_grant",
  },
  physical: {
    sql: "select r.id,r.shop_id,s.service,s.starts_at,case when cancelled_at is not null then 'Hủy' else coalesce(w.status,'Chờ xử lý') end,coalesce(w.version,0) as rev from cuog.assistance_request r join cuog.assistance_slot s on s.id=r.slot_id left join admin_ops.assistance w on w.id=r.id",
    commands: Object.fromEntries(
      [
        ["assign", "Chờ xử lý", "Đã phân công"],
        ["accept", "Đã phân công", "Đang xử lý"],
        ["appointment", "Đang xử lý", "Đã hẹn"],
        ["work", "Đã hẹn", "Đang xử lý"],
        ["resolve", "Đang xử lý", "Đã xử lý"],
      ].map(([action, from, to]) => [
        action,
        `insert into admin_ops.assistance(id,status,version) select id,'${to}',1 from cuog.assistance_request where id=$1 and cancelled_at is null and (($2::int=0 and '${action}'='assign') or exists(select 1 from admin_ops.assistance where id=$1 and version=$2 and status='${from}')) on conflict(id) do update set status=excluded.status,version=admin_ops.assistance.version+1 where admin_ops.assistance.version=$2 and admin_ops.assistance.status='${from}'`,
      ]),
    ),
  },
};
