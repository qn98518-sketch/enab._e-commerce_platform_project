import { BadRequestException, ConflictException } from "@nestjs/common";
import type { Pool, PoolClient } from "pg";
import type { Row } from "./sources";
import spec from "./spec.json";
const reviewQueues: Record<string, string[]> = {
  "seller-app": ["start-review", "assign-reviewer"],
  representatives: ["approve", "reject", "supplement"],
  "seller-evidence": ["approve", "supplement", "reject", "resubmit"],
  appeals: ["assign", "reject", "resolve"],
  renewal: ["assign"],
  "delivery-log": ["read"],
  "b2b-candidates": ["verify-equivalent"],
  "b2b-order-events": ["assign", "resolve", "reject"],
  "finance-report": ["publish", "hide"],
  "auction-finance": ["investigate", "refund-request"],
  inventory: ["review"],
  "b2b-performance": ["review", "escalate"],
  orders: ["flag", "resolve"],
  "order-exceptions": ["assign", "resolve", "reject"],
  disputes: ["assign", "resolve", "reject"],
  shipments: ["flag", "resolve"],
  payments: ["investigate", "match"],
  reconcile: ["investigate", "match"],
  "payment-exceptions": ["assign", "resolve"],
  payouts: ["approve", "adjust"],
  "bank-accounts": ["supplement", "reject"],
  "capability-review": ["approve", "reject", "supplement"],
};
export const isReview = (screen: string, action: string) =>
  reviewQueues[screen]?.includes(action) ?? false;
export async function includeReviews(
  db: Pool | PoolClient,
  screen: string,
  rows: Row[],
) {
  if (!reviewQueues[screen]) return rows;
  const details = (
    await db.query(
      "select target,status,baseline,version from admin_ops.review where screen=$1",
      [screen],
    )
  ).rows;
  const reviews = new Map(details.map((x) => [x.target, x]));
  for (const row of rows) {
    const review = reviews.get(row.id);
    if (review && Number(review.baseline) === row.revision) {
      row.values[row.values.length - 1] = review.status;
      row.review = review.version;
    }
  }
  return rows;
}
export async function decide(
  client: PoolClient,
  screen: string,
  row: Row,
  action: string,
  revision: number,
  review: number,
) {
  if (row.revision !== revision || (row.review || 0) !== review)
    throw new ConflictException();
  const rule = spec.screens
    .find((s) => s.id === screen)
    ?.actions.find(
      (a) => a.key === action && a.from.includes(row.values.at(-1)!),
    );
  if (!rule?.next) throw new BadRequestException();
  if (
    action === "match" &&
    !(
      await client.query(
        "select p.id from enab.payment p join enab.sales_order o on o.id=p.order_id where p.id=$1 and p.status='succeeded' and p.amount=o.total for update",
        [row.id],
      )
    ).rowCount
  )
    throw new ConflictException();
  await client.query(
    `insert into admin_ops.review(screen,target,status,baseline,version) values($1,$2,$3,$4,1)
 on conflict(screen,target) do update set status=excluded.status,baseline=excluded.baseline,version=admin_ops.review.version+1`,
    [screen, row.id, rule.next, revision],
  );
  return rule.next;
}
