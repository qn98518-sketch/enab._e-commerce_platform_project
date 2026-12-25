import { BadRequestException, ConflictException } from "@nestjs/common";
import { z } from "zod";
import type { PoolClient } from "pg";
import { learning, intakeLearning } from "./academy";
import { social, socialEvent } from "./community";
import spec from "./spec.json";
import { randomUUID } from "node:crypto";
const incoming: Record<string, string> = {
  ...learning,
  ...social,
  "b2b-app": "Chờ duyệt",
  "b2b-offers": "Chờ duyệt",
  rfqs: "Chờ xử lý",
  quotes: "Đã gửi",
  "b2b-orders": "Đã xác nhận",
  "b2b-commitments": "Đang hoạt động",
  "b2b-negotiations": "Đã gửi",
  "b2b-review-cases": "Chờ xử lý",
};
const event = z
  .object({
    event: z.string().uuid(),
    screen: z.string(),
    fields: z.array(z.string().trim().min(1).max(1200)),
  })
  .strict();
export async function insert(
  client: PoolClient,
  screen: string,
  fields: string[],
  status: string,
  key: string = randomUUID(),
) {
  const s = spec.screens.find((s) => s.id === screen);
  if (!s || fields.length !== s.labels.length - 2)
    throw new BadRequestException();
  const cells = [key, ...fields, status];
  const result = await client.query(
    "insert into admin_ops.records(id,screen,cells) values($1,$2,$3) on conflict do nothing returning id",
    [key, screen, cells],
  );
  if (!result.rowCount) throw new ConflictException();
  return key;
}
export async function receive(client: PoolClient, input: unknown) {
  const parsed = event.safeParse(input);
  if (!parsed.success || !Object.hasOwn(incoming, parsed.data.screen))
    throw new BadRequestException();
  const { event: key, screen, fields } = parsed.data;
  if (Object.hasOwn(social, screen)) await socialEvent(client, screen, fields);
  if (Object.hasOwn(learning, screen))
    return intakeLearning(client, screen, fields, key);
  if (screen === "b2b-app") {
    const shop = await client.query(
      "select id from enab.shop where id::text=$1 and status='active' for update",
      [fields[0]],
    );
    if (!shop.rowCount || !/^[1-9][0-9]*\s*\/\s*[1-9][0-9]*$/.test(fields[2]))
      throw new BadRequestException();
    const [min, max] = fields[2].split("/").map(Number);
    if (min > max || !Number.isSafeInteger(max))
      throw new BadRequestException();
  }
  return insert(client, screen, fields, incoming[screen], key);
}
export async function business(
  client: PoolClient,
  screen: string,
  action: string,
  cells: string[],
  reason: string,
) {
  if (screen === "b2b-app") {
    await insert(
      client,
      "b2b-assessments",
      [cells[1], cells[2], reason],
      cells.at(-1)!,
    );
    if (action === "pilot") {
      await client.query("SELECT pg_advisory_xact_lock(hashtext($1))", [
        cells[1],
      ]);
      if (
        !(
          await client.query(
            "select id from enab.shop where id::text=$1 and status='active' for update",
            [cells[1]],
          )
        ).rowCount
      )
        throw new ConflictException();
      if (
        (
          await client.query(
            "select id from admin_ops.records where screen='b2b-grants' and cells[2]=$1 and cells[3]=$2 and cells[6]<>'Revoked'",
            [cells[1], cells[2]],
          )
        ).rowCount
      )
        throw new ConflictException();
      await insert(
        client,
        "b2b-grants",
        [cells[1], cells[2], cells[3], cells[5]],
        "Pilot",
      );
    }
  }
  if (screen === "b2b-grants")
    await insert(
      client,
      "b2b-enforcement",
      [cells[1], action, new Date().toISOString()],
      cells.at(-1)!,
    );
}
