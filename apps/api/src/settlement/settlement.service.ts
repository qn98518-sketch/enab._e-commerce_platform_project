import { alert } from "../operations/alerts";
import { ForbiddenException, Inject, Injectable } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { AuthRequest } from "../auth/auth.guard";
import { one, operator, requireState, rows } from "../common/commerce";
import { Database } from "../database/database";
import { record, Tx } from "../seller/audit";
import { Capture, verifyCapture } from "./contracts";
import { reconcileOrder } from "./reconcile";

const maxAttempts = 3;

type Order = {
  id: string;
  reference: string;
  status: string;
  payment_status: string;
  captured: string;
};
async function lock(tx: Tx, id: string) {
  return one<Order>(
    tx,
    sql`select id,reference,status,payment_status,captured
    from seller_orders where id=${id} for update`,
  );
}
async function status(tx: Tx, order: Order) {
  if (order.payment_status === "captured")
    return { state: "captured", captured: order.captured };
  if (["cancelled", "failed", "returned"].includes(order.status))
    return { state: "closed" };
  const attempts = await one<{
    count: number;
    next: Date | null;
    due: boolean;
  }>(
    tx,
    sql`select count(*)::integer as count, max(recorded_at) + interval '30 seconds' as next,
       coalesce(max(recorded_at) + interval '30 seconds' <= clock_timestamp(), true) as due
       from local_payment_verification_attempts where order_id=${order.id}`,
  );
  if (attempts.count >= maxAttempts)
    return { state: "manual_review", attempts: attempts.count };
  if (attempts.count > 0)
    return {
      state: "verifying",
      attempts: attempts.count,
      retryAt: attempts.next,
      retryDue: attempts.due,
    };
  return { state: "unpaid", attempts: 0 };
}

@Injectable()
export class SettlementService {
  constructor(@Inject(Database) private readonly database: Database) {}

  capture(event: Capture, signature: string | undefined, requestId: string) {
    verifyCapture(event, signature);
    return this.database.db.transaction(async (tx) => {
      const order = await lock(tx, event.orderId);
      requireState(event.orderReference === order.reference);
      const [previous] = await rows<{
        order_id: string;
        amount: string;
        provider_reference: string;
      }>(
        tx,
        sql`select order_id,amount,provider_reference from local_payment_captures
        where event_id=${event.eventId}`,
      );
      if (previous) {
        requireState(
          previous.order_id === order.id &&
            previous.amount === String(event.amount) &&
            previous.provider_reference === event.providerReference,
        );
        return { state: "captured", duplicate: true };
      }
      requireState(
        order.payment_status === "unpaid" &&
          order.captured === "0" &&
          !["cancelled", "failed", "returned"].includes(order.status),
      );
      const expected = await one<{ amount: string }>(
        tx,
        sql`select coalesce(sum(unit_price * quantity), 0)::text as amount from order_lines where order_id=${order.id}`,
      );
      requireState(expected.amount === String(event.amount));
      const inserted = await tx.execute(sql`insert into local_payment_captures
        (event_id,order_id,order_reference,provider_reference,amount,currency,request_id)
        values (${event.eventId},${order.id},${event.orderReference},${event.providerReference},
          ${event.amount},${event.currency},${requestId}) on conflict do nothing`);
      requireState(inserted.rowCount === 1);
      await tx.execute(
        sql`update seller_orders set payment_status='captured', captured=${event.amount} where id=${order.id}`,
      );
      return { state: "captured", duplicate: false };
    });
  }

  buyerStatus(req: AuthRequest, id: string) {
    return this.database.db.transaction(
      async (tx) => {
        const order = await one<Order>(
          tx,
          sql`select id,reference,status,payment_status,captured
        from seller_orders where id=${id} and buyer_id=${req.actor.userId}`,
        );
        return status(tx, order);
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }

  timeout(req: AuthRequest, id: string, attemptId: string) {
    return this.database.db.transaction(async (tx) => {
      await operator(tx, req, "finance");
      const order = await lock(tx, id);
      const state = await status(tx, order);
      const [previous] = await rows<{ order_id: string }>(
        tx,
        sql`
        select order_id from local_payment_verification_attempts where id=${attemptId}`,
      );
      if (previous) {
        requireState(previous.order_id === order.id);
        return state;
      }
      if (state.state === "captured" || state.state === "manual_review")
        return state;
      if (order.payment_status !== "unpaid") throw new ForbiddenException();
      requireState(
        state.state === "unpaid" ||
          (state.state === "verifying" && state.retryDue === true),
      );
      const attempt = (state.attempts ?? 0) + 1;
      alert("PAYMENT_TIMEOUT", req.requestId);
      const inserted =
        await tx.execute(sql`insert into local_payment_verification_attempts
        (id,order_id,attempt,request_id) values (${attemptId},${order.id},${attempt},${req.requestId})
        on conflict do nothing`);
      requireState(inserted.rowCount === 1);
      await record(
        tx,
        req,
        "order",
        id,
        attempt === maxAttempts ? "payment.manual_review" : "payment.verifying",
        { attempt },
      );
      return status(tx, order);
    });
  }

  reconcile(req: AuthRequest, id: string) {
    return this.database.db.transaction(
      async (tx) => {
        await operator(tx, req, "finance");
        return reconcileOrder(tx, id);
      },
      { isolationLevel: "repeatable read", accessMode: "read only" },
    );
  }
}
