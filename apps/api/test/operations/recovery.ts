import { localPool } from "../../src/database/database";
import { scenario, seed } from "../../src/database/demo";
import { randomUUID } from "node:crypto";

async function run() {
  if (process.env.NODE_ENV !== "test" || process.env.ENAB_FRESH_DB !== "1")
    throw new Error("Disposable test database required");
  const pool = localPool(true);
  const s = scenario();
  try {
    await seed(pool, s);
    await pool.query("update stores set name='Renamed' where id=$1", [
      s.storeId,
    ]);
    await pool.query(
      "insert into seller_drafts(store_id,name) values ($1,'New draft')",
      [s.storeId],
    );
    const period = randomUUID();
    await pool.query(
      "insert into settlements(id,store_id,start_at,end_at) values ($1,$2,now()-interval '1 hour',now()+interval '1 hour')",
      [period, s.storeId],
    );
    await pool.query(
      "insert into ledger(id,settlement_id,order_id,kind,amount,reason) values ($1,$2,$3,'sale',300000,'Recovery receipt')",
      [randomUUID(), period, s.orderId],
    );
    await pool.query(
      "insert into local_payment_captures(event_id,order_id,order_reference,provider_reference,amount,currency,request_id) values ($1,$2,$3,$4,300000,'VND',$5)",
      [
        randomUUID(),
        s.orderId,
        "DEMO-" + s.orderId,
        randomUUID(),
        randomUUID(),
      ],
    );
  } finally {
    await pool.end();
  }
}
void run();
