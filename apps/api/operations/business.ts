import type { Source } from "./sources";
export const businessViews: Record<string, Source> = {
  "b2b-candidates": {
    sql: `select s.id,s.name,(select round(avg(r.stars),2) from enab.review r join enab.order_item i on i.id=r.item_id where i.shop_id=s.id),null,null,(select count(*) from enab.sales_order where shop_id=s.id and completed_at is not null),coalesce((select cells[6] from admin_ops.records where screen='b2b-invitations' and cells[2]=s.id::text order by updated desc limit 1),'Thiếu KPI'),s.xmin::text as rev from enab.shop s where s.status='active'`,
    commands: {
      invite: `with candidate as (select id,name,gen_random_uuid() as invitation from enab.shop where id=$1 and xmin::text=$2 and status='active' for update) insert into admin_ops.records(id,screen,cells) select invitation,'b2b-invitations',array[invitation::text,id::text,name,now()::text,'—','Đã gửi lời mời'] from candidate where not exists(select 1 from admin_ops.records where screen='b2b-invitations' and cells[2]=$1::uuid::text)`,
    },
  },
  "capacity-plans": {
    sql: "select id,shop_id,capacity,held,greatest(0,capacity-held),active from enab.sku where capacity is not null",
  },
  "capability-review": {
    sql: "select md5(r.id::text||s.id::text)::uuid,r.id,r.cells[3],s.code,r.cells[6],r.cells[7] from admin_ops.records r join enab.sku s on s.shop_id::text=r.cells[2] where r.screen='b2b-app'",
  },
  "b2b-order-events": {
    sql: "select md5('audit-'||id::text)::uuid,target,action,at,reason,'Chờ xử lý' from admin_ops.audit where target like 'b2b-orders/%'",
  },
};
