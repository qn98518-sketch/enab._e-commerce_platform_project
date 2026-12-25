import { BadRequestException, ConflictException } from "@nestjs/common";
import type { PoolClient } from "pg";
import { randomUUID } from "node:crypto";
import spec from "./spec.json";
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
