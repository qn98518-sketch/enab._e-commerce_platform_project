import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { insert } from "./insert";
import type { Source } from "./sources";
export const community: Record<string, Source> = {
  consents: {
    sql: "select c.id,c.user_id,x.title,x.kind,case when c.accepted then 'Đang hoạt động' else 'Đã thu hồi' end,c.xmin::text as rev from enab.consent c join enab.content x on x.id=c.content_id",
    commands: {
      revoke:
        "update enab.consent set accepted=false,recorded_at=now() where id=$1 and xmin::text=$2 and accepted",
    },
  },
  "community-accounts": {
    sql: "select a.id,a.display_name,'Community',case when b.id is null then 'Đang hoạt động' else 'Tạm khóa' end,a.xmin::text as rev from enab.account a left join admin_ops.community_block b on b.id=a.id where a.auth_subject not like 'local-admin:%'",
    commands: {
      lock: "insert into admin_ops.community_block(id) select id from enab.account where id=$1 and xmin::text=$2 and auth_subject not like 'local-admin:%' on conflict do nothing",
      activate:
        "delete from admin_ops.community_block b using enab.account a where b.id=$1 and b.id=a.id and a.xmin::text=$2",
    },
  },
  "community-dashboard": {
    sql: "select screen,count(*) from admin_ops.records where screen in ('posts','comments','groups','members','reports','lives') group by screen",
  },
  "community-report": {
    sql: "select screen,screen,count(*),date_trunc('month',updated),cells[array_length(cells,1)] from admin_ops.records where screen in ('posts','comments','groups','members','reports','lives') group by 1,4,5",
  },
  "live-monitor": {
    sql: "select l.id,l.cells[3],l.cells[4],l.cells[5],(select count(*) from admin_ops.records a where a.screen='auction-lots' and a.cells[2]=l.id::text and a.cells[6]='Đang đấu giá'),l.cells[6] from admin_ops.records l where l.screen='lives'",
  },
  "moderation-history": {
    sql: "select id,target,action,actor,result from admin_ops.audit where actor='moderator' order by id desc",
  },
  "auction-finance": {
    sql: "select id,cells[2],cells[3],cells[4],id,case when cells[6]='Đã thanh toán' then 'Thành công' else 'Đang xác minh' end,xmin::text as rev from admin_ops.records where screen='auction-orders'",
  },
};
export const social: Record<string, string> = {
  posts: "Chờ duyệt",
  comments: "Chờ duyệt",
  members: "Đang hoạt động",
  tags: "Chờ duyệt",
  reports: "Chờ xử lý",
  "mentor-requests": "Chờ xử lý",
  "community-sanctions": "Chờ duyệt",
  lives: "Chờ duyệt",
  "auction-lots": "Bản nháp",
  "auction-bids": "Đã ghi nhận",
  "live-chat": "Đang hiển thị",
  "moderation-appeals": "Chờ xử lý",
  "auction-aftersales": "Chờ xử lý",
  beneficiaries: "Chờ duyệt",
};
export async function socialEvent(
  client: PoolClient,
  screen: string,
  f: string[],
) {
  const authors: Record<string, number> = {
    posts: 1,
    comments: 1,
    lives: 1,
    "auction-bids": 1,
    "live-chat": 1,
    tags: 0,
    "mentor-requests": 0,
  };
  if (
    Object.hasOwn(authors, screen) &&
    (
      await client.query(
        "select 1 from admin_ops.community_block where id::text=$1",
        [f[authors[screen]]],
      )
    ).rowCount
  )
    throw new ConflictException();
  if (screen === "auction-lots") {
    if (!/^[0-9]{1,14}$/.test(f[2])) throw new BadRequestException();
    const live = await client.query(
      "select id from admin_ops.records where screen='lives' and id::text=$1 and cells[6] in ('Đã lên lịch','Đang phát') for update",
      [f[0]],
    );
    if (!live.rowCount) throw new ConflictException();
    f[3] = "0";
  }
  if (screen === "auction-bids") {
    if (!/^[1-9][0-9]{0,13}$/.test(f[2])) throw new BadRequestException();
    const updated = await client.query(
      "update admin_ops.records set cells[4]=$1,cells[5]=(cells[5]::int+1)::text,revision=revision+1,updated=now() where screen='auction-lots' and id::text=$2 and cells[6]='Đang đấu giá' and cells[4]::bigint<$1::text::bigint",
      [f[2], f[0]],
    );
    if (!updated.rowCount) throw new ConflictException();
    f[3] = new Date().toISOString();
  }
}
export async function moderate(
  client: PoolClient,
  screen: string,
  action: string,
  cells: string[],
) {
  if (screen === "auction-lots" && action === "open") {
    const live = await client.query(
      "update admin_ops.records set cells[6]='Đang phát',revision=revision+1 where id::text=$1 and screen='lives' and cells[6] in ('Đang phát','Đã lên lịch')",
      [cells[1]],
    );
    if (!live.rowCount) throw new ConflictException();
  }
  if (screen === "auction-lots" && action === "end") {
    const bid = (
      await client.query(
        "select cells from admin_ops.records where screen='auction-bids' and cells[2]=$1 order by cells[4]::bigint desc limit 1",
        [cells[0]],
      )
    ).rows[0];
    if (bid)
      await insert(
        client,
        "auction-orders",
        [cells[0], bid.cells[2], bid.cells[3], "—"],
        "Chờ thanh toán",
      );
  }
  if (screen === "beneficiaries" && action === "approve") {
    const match = await client.query(
      "select c.id from enab.consent c join enab.claim v on v.id::text=$2 join enab.shop s on s.id=v.shop_id and s.owner_id=c.user_id where c.id::text=$3 and c.user_id::text=$1 and c.accepted and v.status='approved' and (v.valid_until is null or v.valid_until>now()) for update",
      [cells[1], cells[2], cells[3]],
    );
    if (!match.rowCount) throw new ConflictException();
  }
}
