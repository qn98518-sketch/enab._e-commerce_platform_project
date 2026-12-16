import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { SQL, sql } from "drizzle-orm";
import { z } from "zod";
import { AuthRequest } from "../auth/auth.guard";
import { Tx } from "../seller/audit";
export type Row = Record<string, unknown>;
export async function rows<T extends Row = Row>(
  tx: Tx,
  query: SQL,
): Promise<T[]> {
  return (await tx.execute(query)).rows as T[];
}
export async function one<T extends Row = Row>(tx: Tx, query: SQL): Promise<T> {
  const [row] = await rows<T>(tx, query);
  if (!row) throw new ForbiddenException();
  return row;
}
export async function store(tx: Tx, req: AuthRequest): Promise<string> {
  const selected = req.headers["x-store-id"];
  if (selected !== undefined && !z.uuid().safeParse(selected).success)
    throw new BadRequestException();
  const matches = await rows<{ store_id: string }>(
    tx,
    sql`select store_id from memberships where role='owner' and user_id=${req.actor.userId} ${selected ? sql`and store_id=${selected}` : sql.empty()} limit 2`,
  );
  if (matches.length !== 1 || !matches[0]) throw new ForbiddenException();
  return matches[0].store_id;
}
export async function operator(
  tx: Tx,
  req: AuthRequest,
  kind: "carrier" | "operations" | "finance",
): Promise<void> {
  await one(
    tx,
    sql`select 1 from local_operators where user_id=${req.actor.userId} and kind=${kind}`,
  );
}
export function requireState(valid: boolean): asserts valid {
  if (!valid) throw new ConflictException();
}
export const note = z.string().trim().min(1).max(1000);
export const instant = z.iso.datetime({ offset: true });
export const dateRange = { from: instant.optional(), to: instant.optional() };
export function validRange(input: { from?: string; to?: string }): boolean {
  return (
    !input.from || !input.to || Date.parse(input.from) < Date.parse(input.to)
  );
}
