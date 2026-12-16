import { Pool } from "pg";
import { randomUUID, randomBytes } from "node:crypto";
import { hashToken } from "../auth/session.service";
export const identity = () => ({
  id: randomUUID(),
  token: randomBytes(32).toString("hex"),
});
export function scenario() {
  return {
    owner: identity(),
    buyer: identity(),
    other: identity(),
    carrier: identity(),
    operations: identity(),
    finance: identity(),
    storeId: randomUUID(),
    orderId: randomUUID(),
    lineId: randomUUID(),
    skuId: randomUUID(),
    cancelled: randomUUID(),
  };
}
export type Scenario = ReturnType<typeof scenario>;
export async function seed(pool: Pool, s: Scenario): Promise<void> {
  const tx = await pool.connect();
  try {
    await tx.query("begin");
    for (const person of [
      s.owner,
      s.buyer,
      s.other,
      s.carrier,
      s.operations,
      s.finance,
    ]) {
      await tx.query("insert into users(id,verified_email) values($1,$2)", [
        person.id,
        person.id + "@example.test",
      ]);
      await tx.query(
        "insert into local_sessions(digest,user_id,expires_at) values($1,$2,now()+interval '1 hour')",
        [hashToken(person.token), person.id],
      );
    }
    for (const kind of ["carrier", "operations", "finance"] as const)
      await tx.query("insert into local_operators values($1,$2)", [
        s[kind].id,
        kind,
      ]);
    await tx.query("insert into stores(id,name) values($1,'Demo shop')", [
      s.storeId,
    ]);
    await tx.query(
      "insert into memberships(user_id,store_id,role) values($1,$2,'owner')",
      [s.owner.id, s.storeId],
    );
    await tx.query(
      "insert into skus(id,store_id,product_id,name,stock,unit_price) values($1,$2,'1','Woven bag',10,150000)",
      [s.skuId, s.storeId],
    );
    for (const id of [s.orderId, s.cancelled])
      await tx.query(
        `insert into seller_orders(id,store_id,buyer_id,reference,recipient,delivery_address,due_at,status,cancellation_reason,payment_status,captured)
 values($1,$2,$3,$4,'Demo buyer','Test address',now()+interval '1 day',$5,$6,'captured',300000)`,
        [
          id,
          s.storeId,
          s.buyer.id,
          "DEMO-" + id,
          id === s.cancelled ? "cancelled" : "pending",
          id === s.cancelled ? "Buyer cancelled" : null,
        ],
      );
    await tx.query("insert into order_lines values($1,$2,$3,$4,2,150000)", [
      s.lineId,
      s.storeId,
      s.orderId,
      s.skuId,
    ]);
    await tx.query("commit");
  } catch (error) {
    await tx.query("rollback");
    throw error;
  } finally {
    tx.release();
  }
}
