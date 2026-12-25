import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from "@nestjs/common";
import { z } from "zod";
import type { Pool, PoolClient } from "pg";
const actions = new Map([
  ["payouts", "record-payout"],
  ["refunds", "refund"],
  ["auction-finance", "match"],
  ["bank-accounts", "approve"],
  ["assisted", "approve"],
]);
export const needsReceipt = (screen: string, action: string) =>
  actions.get(screen) === action;
const evidence = z
  .object({
    event: z.string().uuid(),
    target: z.string().uuid(),
    screen: z.enum([
      "payouts",
      "refunds",
      "auction-finance",
      "bank-accounts",
      "assisted",
    ]),
    reference: z.string().trim().min(1).max(120),
    amount: z
      .string()
      .regex(/^[1-9][0-9]{0,15}$/)
      .optional(),
  })
  .strict();
// Loopback adapter only. No transfer is initiated here.
export async function receiveEvidence(db: Pool, body: unknown) {
  const p = evidence.safeParse(body);
  if (!p.success) throw new BadRequestException();
  const { event, target, screen, reference, amount } = p.data;
  if (["payouts", "refunds", "auction-finance"].includes(screen) !== !!amount)
    throw new BadRequestException();
  const saved = await db.query(
    `insert into admin_ops.receipt(event,target,screen,reference,amount) values($1,$2,$3,$4,$5) on conflict do nothing`,
    [event, target, screen, reference, amount],
  );
  if (!saved.rowCount) throw new ConflictException();
  return { event };
}
export async function confirm(
  client: PoolClient,
  screen: string,
  key: string,
  revision: number,
) {
  const receipt = (
    await client.query(
      "select reference,amount from admin_ops.receipt where target=$1 and screen=$2 and used_at is null for update",
      [key, screen],
    )
  ).rows[0];
  if (!receipt) throw new ForbiddenException();
  const values = [key, String(revision), receipt.reference];
  let result;
  switch (screen) {
    case "bank-accounts":
      result = await client.query(
        "update enab.payout_account set verified_at=now() where id=$1 and xmin::text=$2 and recipient_ref=$3 and verified_at is null",
        values,
      );
      break;
    case "assisted":
      result = await client.query(
        `update enab.draft_grant g set helper_id=a.id,accepted_at=now(),status='active' from enab.account a where g.id=$1 and g.xmin::text=$2 and a.id::text=$3 and lower(a.email)=lower(g.invite_email) and a.email_verified_at is not null and a.status='active' and g.status='pending' and now()<g.invite_until`,
        values,
      );
      break;
    case "refunds":
      result = await client.query(
        "update enab.refund set status='succeeded',settled_at=now(),external_ref=$3 where id=$1 and xmin::text=$2 and approved_at is not null and status='pending' and amount=$4",
        [...values, receipt.amount],
      );
      break;
    case "payouts":
      result = await client.query(
        `update enab.payout p set status='succeeded',paid_at=now(),external_ref=$3 where id=$1 and xmin::text=$2 and status='pending' and amount=$4 and exists(select 1 from admin_ops.review where target=p.id::text and screen='payouts' and baseline=$2::text::bigint and status='Đã duyệt') returning settlement_id`,
        [...values, receipt.amount],
      );
      if (result.rowCount)
        await client.query(
          "update enab.settlement set status='paid' where id=$1 and status='approved'",
          [result.rows[0].settlement_id],
        );
      break;
    case "auction-finance":
      result = await client.query(
        `update admin_ops.records set revision=revision+1,cells[6]='Đã thanh toán',updated=now() where id=$1 and xmin::text=$2 and screen='auction-orders' and cells[4]=$3 and cells[6] in ('Chờ thanh toán','Đã thanh toán')`,
        [key, String(revision), receipt.amount],
      );
      break;
  }
  if (result?.rowCount !== 1) throw new ConflictException();
  await client.query(
    "update admin_ops.receipt set used_at=now() where target=$1 and screen=$2",
    [key, screen],
  );
}
