import type { PoolClient } from "pg";
import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Source } from "./sources";
import { insert } from "./channels";
export const academy: Record<string, Source> = {
  "academy-dashboard": {
    sql: "select screen,count(*) from admin_ops.records where screen in ('courses','learners','certificates','submissions','workshops','event-regs') group by screen",
  },
  "certificate-eligibility": {
    sql: `select l.id,l.cells[2],l.cells[3],l.cells[4],c.id,case when l.cells[4]='100%' then 'Đủ điều kiện' else 'Chưa hoàn thành' end from admin_ops.records l left join admin_ops.records c on c.screen='certificates' and c.cells[2]=l.cells[2] and c.cells[3]=l.cells[3] where l.screen='learners'`,
  },
};
export const learning: Record<string, string> = {
  learners: "Đang học",
  submissions: "Chờ xử lý",
  "event-regs": "Chờ duyệt",
  "academy-feedback": "Chờ duyệt",
  "learning-events": "Đã ghi nhận",
};
export async function intakeLearning(
  client: PoolClient,
  screen: string,
  f: string[],
  key: string,
) {
  if (screen === "learners" || screen === "event-regs") {
    const workshop = screen === "event-regs";
    const parent = (
      await client.query(
        "select cells from admin_ops.records where id::text=$1 and screen=$2 and cells[5]='Đã xuất bản' for update",
        [f[1], workshop ? "workshops" : "courses"],
      )
    ).rows[0];
    if (!parent) throw new BadRequestException();
    const siblings = (
      await client.query(
        "select cells from admin_ops.records where (screen=$1 or screen=$2) and cells[3]=$3 and cells[5] not in ('Hủy','Từ chối')",
        [screen, workshop ? "workshop-waitlist" : screen, f[1]],
      )
    ).rows;
    if (siblings.some((r) => r.cells[1] === f[0]))
      throw new ConflictException();
    if (workshop) {
      const capacity = Number(parent.cells[3]);
      if (!Number.isSafeInteger(capacity) || capacity < 1)
        throw new BadRequestException();
      if (siblings.length >= capacity)
        return insert(
          client,
          "workshop-waitlist",
          [f[0], f[1], new Date().toISOString()],
          "Chờ xử lý",
          key,
        );
      f[2] = "Chưa điểm danh";
    } else f[2] = "0%";
  }
  if (screen === "learning-events") {
    const progress = Number(f[3]?.replace("%", ""));
    const row = (
      await client.query(
        "select cells from admin_ops.records where id::text=$1 and screen='learners' for update",
        [f[0]],
      )
    ).rows[0];
    if (
      !row ||
      !Number.isInteger(progress) ||
      progress < 0 ||
      progress > 100 ||
      progress <= parseInt(row.cells[3])
    )
      throw new BadRequestException();
    await client.query(
      "update admin_ops.records set cells[4]=$1,revision=revision+1 where id::text=$2",
      [progress + "%", f[0]],
    );
    if (progress === 100)
      await insert(
        client,
        "certificates",
        [row.cells[1], row.cells[2], "100%"],
        "Chờ duyệt",
      );
  }
  if (screen === "academy-feedback" && !/^[1-5]$/.test(f[2]))
    throw new BadRequestException();
  return insert(client, screen, f, learning[screen], key);
}
export async function registration(
  client: PoolClient,
  action: string,
  cells: string[],
) {
  if (action === "attendance") cells[3] = "Đã điểm danh";
  if (action !== "cancel" && action !== "reject") return;
  await client.query(
    "select id from admin_ops.records where id::text=$1 for update",
    [cells[2]],
  );
  const wait = (
    await client.query(
      "delete from admin_ops.records where id=(select id from admin_ops.records where screen='workshop-waitlist' and cells[3]=$1 order by updated limit 1 for update) returning cells",
      [cells[2]],
    )
  ).rows[0];
  if (wait)
    await insert(
      client,
      "event-regs",
      [wait.cells[1], cells[2], "Chưa điểm danh"],
      "Chờ duyệt",
      wait.cells[0],
    );
}
