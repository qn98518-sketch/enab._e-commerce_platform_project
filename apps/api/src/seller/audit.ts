import { Database } from "../database/database";
import { audits } from "../database/schema";
import { AuthRequest } from "../auth/auth.guard";
import { openPrivate, sealPrivate } from "../security/seal";

type Event = typeof audits.$inferSelect;
function protect(value: string, context: string) {
  return (
    "sealed:v1:" + sealPrivate(Buffer.from(value), context).toString("base64")
  );
}
function reveal(value: string, context: string) {
  return openPrivate(
    Buffer.from(value.slice(10), "base64"),
    context,
  ).toString();
}

// Called only after the grant owner's history access check.
export function ownerEvent(event: Event): Event {
  const context = event.requestId + ":" + event.targetId;
  function snapshot(value: unknown, side: string): unknown {
    if (typeof value === "string" && value.startsWith("sealed:v1:"))
      return JSON.parse(reveal(value, context + side)) as unknown;
    return value;
  }
  return {
    ...event,
    before: snapshot(event.before, ":before"),
    after: snapshot(event.after, ":after"),
    reason: event.reason?.startsWith("sealed:v1:")
      ? reveal(event.reason, context + ":reason")
      : event.reason,
  };
}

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
  const context = ctx.requestId + ":" + targetId.toLowerCase();
  const privateEdit = action === "draft.updated";
  await tx.insert(audits).values({
    actorId: ctx.actor.userId,
    requestId: ctx.requestId,
    targetType,
    targetId,
    action,
    after: privateEdit
      ? protect(JSON.stringify(after), context + ":after")
      : after,
    before: privateEdit
      ? protect(JSON.stringify(before), context + ":before")
      : before,
    reason: reason ? protect(reason, context + ":reason") : undefined,
  });
}
