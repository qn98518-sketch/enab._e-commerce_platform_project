import { Pool } from "pg";
import { scenario } from "../database/demo";
import { hashToken } from "../auth/session.service";
import { strict as assert } from "node:assert";
export async function fixture(pool: Pool) {
  const s = scenario();
  const tx = await pool.connect();
  try {
    await tx.query("begin");
    await tx.query("set local search_path=pg_catalog,enab,public");
    for (const kind of [
      "owner",
      "buyer",
      "other",
      "carrier",
      "finance",
      "operations",
    ] as const) {
      const p = s[kind];
      await tx.query(
        "insert into public.users(id,verified_email,support_agent) values($1,$2,$3)",
        [p.id, p.id + "@example.test", kind === "operations"],
      );
      await tx.query(
        "insert into public.local_sessions(digest,user_id,expires_at) values($1,$2,now()+interval '1 hour')",
        [hashToken(p.token), p.id],
      );
      await tx.query(
        "insert into account(id,auth_subject,email,display_name,email_verified_at) values($1,$2,$3,$4,now())",
        [p.id, "local:" + p.id, p.id + "@example.test", kind],
      );
      if (["carrier", "operations", "finance"].includes(kind))
        await tx.query("insert into public.local_operators values($1,$2)", [
          p.id,
          kind,
        ]);
    }
    const id = async (
      query: string,
      args: string[] = [],
    ): Promise<typeof s.orderId> => (await tx.query(query, args)).rows[0].id;
    const application = await id(
      "insert into application(applicant_id,subject_type,legal_name,status) values($1,'individual','Local owner','approved') returning id",
      [s.owner.id],
    );
    await tx.query(
      "insert into shop(id,owner_id,application_id,name,status) values($1,$2,$3,'Local shop','active')",
      [s.storeId, s.owner.id, application],
    );
    await tx.query(
      "insert into payout_account(shop_id,recipient_ref,masked_label,verified_at) values($1,$2,'****1234',now())",
      [s.storeId, s.storeId],
    );
    const category = await id(
      "insert into category(name) values('Local drafts') returning id",
    );
    const product = await id(
      "insert into product(shop_id,category_id,status,published_at) values($1,$2,'live',now()) returning id",
      [s.storeId, category],
    );
    const listing = await id(
      "insert into listing(product_id,version,title,description,status) values($1,1,'Bag','Canvas bag','approved') returning id",
      [product],
    );
    await tx.query(
      "insert into listing_image values($1,0,'local/bag','Canvas bag')",
      [listing],
    );
    await tx.query(
      "insert into sku(id,shop_id,product_id,code,legacy_id,price,stock) values($1,$2,$3,'BAG',$4,150000,10)",
      [s.skuId, s.storeId, product, "bag-" + s.skuId],
    );
    await tx.query("set local role enab_app");
    await tx.query("select set_config('enab.actor_id',$1,true)", [s.buyer.id]);
    const quote = {
      shop_id: s.storeId,
      source: "buy_now",
      items: [{ sku_id: s.skuId, price: 150000, quantity: 2 }],
      shipping: 0,
      total: 300000,
      recipient: {
        name: "Demo",
        phone: "0000000000",
        city: "Local",
        address: "Example",
      },
      delivery: "standard",
      method: "online",
    };
    const place = (key: string) =>
      id("select enab.place_order($1,$2,now()+interval '1 day') id", [
        key,
        JSON.stringify(quote),
      ]);
    s.orderId = await place("local");
    assert.equal(await place("local"), s.orderId);
    s.cancelled = await place("cancel");
    await tx.query(
      "select enab.order_transition($1,'cancelled','Local cancellation')",
      [s.cancelled],
    );
    s.lineId = await id("select id from order_item where order_id=$1", [
      s.orderId,
    ]);
    await tx.query("set constraints all immediate");
    await tx.query("reset role");
    await tx.query(
      "insert into payment(order_id,provider,external_ref,amount,status,settled_at) values($1,'local',$2,300000,'succeeded',now())",
      [s.orderId, s.orderId],
    );
    await tx.query("commit");
    return { ...s, product };
  } catch (e) {
    await tx.query("rollback");
    throw e;
  } finally {
    tx.release();
  }
}
