import type { Source } from "./sources";
export const monitoring: Record<string, Source> = {
  "sync-events": {
    sql: "select md5(id::text)::uuid,topic,'Outbox',entity_id,event_key,case when sent_at is not null then 'Đã gửi' when last_error_code is not null then 'Lỗi' else 'Chờ xử lý' end,xmin::text as rev from enab.outbox",
    commands: {
      retry:
        "update enab.outbox set available_at=now(),last_error_code=null where md5(id::text)::uuid=$1 and xmin::text=$2 and sent_at is null and last_error_code is not null and (locked_until is null or locked_until<now())",
    },
  },
  "delivery-log": {
    sql: "select id,recipient_id,event_key,body,created_at,case when read_at is null then 'Mới' else 'Đã đọc' end from enab.notification",
  },
  "event-failures": {
    sql: "select md5(id::text)::uuid,topic,'Outbox',entity_id,last_error_code,'Thất bại',xmin::text as rev from enab.outbox where last_error_code is not null and sent_at is null",
  },
  "sync-recovery": {
    sql: "select id,topic,'Outbox',entity_id,attempts,case when sent_at is not null then 'Đã gửi' else 'Chờ xử lý' end from enab.outbox where attempts>0",
  },
  "b2b-performance": {
    sql: "select shop_id,shop_id,null,null,count(distinct buyer_id),null,'Chờ xử lý' from enab.sales_order where completed_at is not null group by shop_id",
  },
  "b2b-kpi-detail": {
    sql: `select o.shop_id,date_trunc('month',o.created_at),(select round(avg(r.stars),2) from enab.review r join enab.order_item i on i.id=r.item_id where i.shop_id=o.shop_id),count(*) filter(where exists(select 1 from enab.order_event e where e.order_id=o.id and e.status='confirmed' and e.occurred_at<=o.created_at+interval '24 hours')),count(*) filter(where exists(select 1 from enab.shipment s where s.order_id=o.id and s.handed_over_at<=o.handover_by)),count(o.completed_at),count(*) from enab.sales_order o group by 1,2`,
  },
  "channel-preview": {
    sql: "select target,result from admin_ops.audit where actor='channel' order by id desc limit 500",
  },
};
monitoring["event-failures"].commands = monitoring["sync-events"].commands;
