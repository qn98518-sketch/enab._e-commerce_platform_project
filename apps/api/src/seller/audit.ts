import { Database } from "../database/database";
import { audits } from "../database/schema";
import { AuthRequest } from "../auth/auth.guard";
export type Tx = Parameters<Parameters<Database["db"]["transaction"]>[0]>[0];
export type Context = Pick<AuthRequest, "actor" | "requestId">;
export async function record(
  tx: Tx,
  ctx: Context,
  targetType:
    | "draft"
    | "delegation"
    | "ticket"
    | "order"
    | "shipment"
    | "return"
    | "finance"
    | "promotion"
    | "review",
  targetId: string,
  action: string,
  after?: unknown,
  before?: unknown,
  reason?: string,
): Promise<void> {
  await tx.insert(audits).values({
    actorId: ctx.actor.userId,
    requestId: ctx.requestId,
    targetType,
    targetId,
    action,
    after,
    before,
    reason,
  });
}
