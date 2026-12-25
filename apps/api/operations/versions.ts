import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { publish } from "./catalog";
import spec from "./spec.json";

export async function versionDecision(
  client: PoolClient,
  id: string,
  revision: number,
  action: string,
) {
  if (action === "restore-version") {
    const content = (
      await client.query(
        "select * from enab.content where id=$1 and xmin::text=$2 and published_at is not null and published_at<=now() for update",
        [id, String(revision)],
      )
    ).rows[0];
    if (!content) throw new ConflictException();
    await client.query("select pg_advisory_xact_lock(hashtext($1))", [
      content.kind + "/" + content.slug,
    ]);
    await client.query(
      "update enab.content set ends_at=now() where kind=$1 and slug=$2 and published_at<now() and (ends_at is null or ends_at>now())",
      [content.kind, content.slug],
    );
    await client.query(
      "insert into enab.content(kind,slug,version,title,body,published_at) select $1,$2,max(version)+1,$3,$4,now() from enab.content where kind=$1 and slug=$2",
      [content.kind, content.slug, content.title, content.body],
    );
    return;
  }
  const row = (
    await client.query(
      "select screen,cells from admin_ops.records where id=$1 and revision=$2 and screen in ('banners','collections','stories','policies') for update",
      [id, revision],
    )
  ).rows[0];
  if (!row) throw new ConflictException();
  const rule = spec.screens
    .find((s) => s.id === "cms-versions")
    ?.actions.find(
      (a) => a.key === action && a.from.includes(row.cells.at(-1)),
    );
  if (!rule?.next) throw new BadRequestException();
  row.cells[row.cells.length - 1] = rule.next;
  await publish(client, row.screen, action, row.cells);
  await client.query(
    "update admin_ops.records set revision=revision+1,cells=$2,updated=now() where id=$1",
    [id, row.cells],
  );
}
