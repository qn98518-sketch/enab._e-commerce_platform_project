import { INestApplication } from "@nestjs/common";
import request from "supertest";
import { createApp } from "../src/bootstrap";
import { scenario, seed } from "../src/database/demo";
import { localPool } from "../src/database/database";
export function commerce() {
  const pool = localPool(true),
    s = scenario();
  let app: INestApplication;
  beforeAll(async () => {
    await seed(pool, s);
    app = await createApp();
    await app.init();
  });
  afterAll(async () => {
    await app?.close();
    const ids = [
      s.owner,
      s.other,
      s.buyer,
      s.carrier,
      s.operations,
      s.finance,
    ].map((x) => x.id);
    try {
      await pool.query(
        "delete from review_replies where review_id in(select id from store_reviews where line_id=$1)",
        [s.lineId],
      );
      await pool.query("delete from store_reviews where line_id=$1", [
        s.lineId,
      ]);
      for (const table of ["promotion_items", "promotions", "expenses"])
        await pool.query("delete from " + table + " where store_id=$1", [
          s.storeId,
        ]);
      await pool.query("delete from cases where actor_id=$1", [s.owner.id]);
      for (const table of ["payouts", "ledger"])
        await pool.query(
          "delete from " +
            table +
            " where settlement_id in(select id from settlements where store_id=$1)",
          [s.storeId],
        );
      await pool.query("delete from settlements where store_id=$1", [
        s.storeId,
      ]);
      await pool.query("delete from audit_events where actor_id=any($1)", [
        ids,
      ]);
      await pool.query(
        "delete from messages where conversation_id in (select id from conversations where order_id in (select id from seller_orders where store_id=$1))",
        [s.storeId],
      );
      await pool.query(
        "delete from conversations where order_id in (select id from seller_orders where store_id=$1)",
        [s.storeId],
      );
      for (const table of ["refunds", "return_evidence"])
        await pool.query(
          "delete from " +
            table +
            " where return_id in(select id from return_requests where line_id=$1)",
          [s.lineId],
        );
      await pool.query("delete from return_requests where line_id=$1", [
        s.lineId,
      ]);
      for (const table of ["quick_replies", "notifications"])
        await pool.query("delete from " + table + " where store_id=$1", [
          s.storeId,
        ]);
      for (const table of ["shipment_events", "handovers"])
        await pool.query(
          "delete from " +
            table +
            " where shipment_id in(select id from shipments where line_id in(select id from order_lines where store_id=$1))",
          [s.storeId],
        );
      await pool.query(
        "delete from shipments where line_id in(select id from order_lines where store_id=$1)",
        [s.storeId],
      );
      for (const table of [
        "order_lines",
        "seller_orders",
        "skus",
        "memberships",
      ])
        await pool.query("delete from " + table + " where store_id=$1", [
          s.storeId,
        ]);
      await pool.query("delete from stores where id=$1", [s.storeId]);
      for (const table of ["local_operators", "local_sessions"])
        await pool.query("delete from " + table + " where user_id=any($1)", [
          ids,
        ]);
      await pool.query("delete from users where id=any($1)", [ids]);
    } finally {
      await pool.end();
    }
  });
  function api(person = s.owner) {
    const c = request(app.getHttpServer()),
      auth = { Authorization: "Bearer " + person.token };
    return {
      get: (path: string) => c.get("/api/" + path).set(auth),
      post: (path: string, data: object = {}) =>
        c
          .post("/api/" + path)
          .set(auth)
          .send(data),
      patch: (path: string, data: object = {}) =>
        c
          .patch("/api/" + path)
          .set(auth)
          .send(data),
    };
  }
  return { pool, s, api, app: () => app };
}
