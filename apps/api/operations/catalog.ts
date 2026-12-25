import type { PoolClient } from "pg";
import type { Source } from "./sources";
export const catalog: Record<string, Source> = {
  products: {
    sql: `select p.id,(select title from enab.listing where product_id=p.id order by version desc limit 1),s.name,c.name,(select count(*) from enab.sku where product_id=p.id),case p.status when 'live' then 'Đang hoạt động' when 'stopped' then 'Tạm khóa' else p.status end,p.xmin::text as rev from enab.product p join enab.shop s on s.id=p.shop_id left join enab.category c on c.id=p.category_id`,
    commands: {
      lock: "update enab.product set status='stopped' where id=$1 and xmin::text=$2 and status='live'",
      activate:
        "update enab.product p set status='live' where id=$1 and xmin::text=$2 and status='stopped' and published_at is not null and exists(select 1 from enab.listing where product_id=p.id and status='approved')",
    },
  },
  "product-review": {
    sql: `select l.id,l.title,p.shop_id,p.category_id,l.submitted_at,case l.status when 'submitted' then 'Chờ duyệt' when 'approved' then 'Đã duyệt' when 'rejected' then 'Từ chối' when 'needs_info' then 'Cần bổ sung' else l.status end,l.xmin::text as rev from enab.listing l join enab.product p on p.id=l.product_id where l.status<>'draft'`,
    commands: Object.fromEntries(
      [
        ["approve", "approved"],
        ["reject", "rejected"],
        ["supplement", "needs_info"],
      ].map(([action, status]) => [
        action,
        `update enab.listing set status='${status}',reason=$3,reviewed_by=$4,reviewed_at=now() where id=$1 and xmin::text=$2 and status='submitted' and created_by is distinct from $4`,
      ]),
    ),
  },
  taxonomy: {
    sql: "select id,name,parent_id,null,null,case when active then 'Đang hoạt động' else 'Tạm khóa' end,xmin::text as rev from enab.category",
    commands: {
      activate:
        "update enab.category set active=true where id=$1 and xmin::text=$2 and not active",
      lock: "update enab.category set active=false where id=$1 and xmin::text=$2 and active",
    },
  },
  "b2c-offers": {
    sql: "select id,code,shop_id,price,stock-held,case when active then 'Đang hoạt động' else 'Tạm khóa' end,xmin::text as rev from enab.sku",
    commands: {
      activate:
        "update enab.sku set active=true where id=$1 and xmin::text=$2 and not active",
      lock: "update enab.sku set active=false where id=$1 and xmin::text=$2 and active",
    },
  },
  inventory: {
    sql: "select id,product_id,shop_id,stock,held,capacity,case when active then 'Đang hoạt động' else 'Tạm khóa' end,xmin::text as rev from enab.sku",
    commands: {
      "adjust-stock": `with changed as (update enab.sku set stock=stock+$5::int where id=$1 and xmin::text=$2 and active and stock+$5::int>=held returning id)
 insert into enab.inventory_event(sku_id,event_key,action,stock_delta,held_delta,reason,actor_id)
 select id,gen_random_uuid()::text,'adjust',$5::int,0,$3,$4 from changed`,
    },
  },
  variants: {
    sql: "select id,product_id,variant,unit,price,case when active then 'Đang hoạt động' else 'Tạm khóa' end,xmin::text as rev from enab.sku",
    commands: {
      activate:
        "update enab.sku set active=true where id=$1 and xmin::text=$2 and not active",
      lock: "update enab.sku set active=false where id=$1 and xmin::text=$2 and active",
    },
  },
  "stock-history": {
    sql: "select id,sku_id,item_id,stock_delta,occurred_at,action from enab.inventory_event",
  },
  reviews: {
    sql: "select item_id,item_name,stars,body,null,case visibility when 'public' then 'Đang hiển thị' when 'hidden' then 'Đang ẩn' else 'Chờ xử lý' end,r.xmin::text as rev from enab.review r join enab.order_item i on i.id=r.item_id",
    commands: {
      hide: "update enab.review set visibility='hidden' where item_id=$1 and xmin::text=$2 and visibility in ('public','pending')",
      resolve:
        "update enab.review set visibility='public' where item_id=$1 and xmin::text=$2 and visibility='pending'",
      restore:
        "update enab.review set visibility='public' where item_id=$1 and xmin::text=$2 and visibility='hidden'",
    },
  },
  vouchers: {
    sql: "select id,title,percent_off,shop_id,case when enabled then 'Đang hoạt động' else 'Tạm khóa' end,xmin::text as rev from enab.voucher",
    commands: {
      activate:
        "update enab.voucher set enabled=true,published_at=now(),suspended_reason=null where id=$1 and xmin::text=$2 and not enabled and ends_at>now()",
      lock: "update enab.voucher set enabled=false,suspended_reason=$3 where id=$1 and xmin::text=$2 and enabled",
    },
  },
  "cms-versions": {
    sql: "select id,kind,slug,version,title,case when published_at is null then 'Bản nháp' when ends_at<=now() then 'Đang ẩn' else 'Đã xuất bản' end,xmin::text as rev from enab.content union all select id,screen,id::text,revision,cells[2],cells[array_length(cells,1)],revision::text from admin_ops.records r where screen in ('banners','stories','collections','policies') and not exists(select 1 from enab.content c where c.id=r.id)",
  },
  "cms-preview": {
    sql: "select id,kind,title,version,published_at from enab.content",
  },
  "publication-preview": {
    sql: "select id,kind,title,published_at,version,ends_at from enab.content",
  },
};
const kinds = new Map([
  ["banners", "banner"],
  ["stories", "story"],
  ["collections", "collection"],
  ["policies", "policy"],
]);
export async function publish(
  client: PoolClient,
  screen: string,
  action: string,
  cells: string[],
) {
  const kind = kinds.get(screen);
  if (!kind) return;
  if (action === "publish")
    await client.query(
      "insert into enab.content(id,kind,slug,version,title,body,published_at) values($1,$2,$3,1,$4,$5,now())",
      [
        cells[0],
        kind,
        "admin-" + cells[0],
        cells[1],
        cells.slice(2, -1).join("\n"),
      ],
    );
  if (action === "hide")
    await client.query(
      "update enab.content set ends_at=now() where id=$1 and kind=$2",
      [cells[0], kind],
    );
}
