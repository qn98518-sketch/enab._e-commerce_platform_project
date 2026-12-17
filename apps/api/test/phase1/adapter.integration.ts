import { randomUUID } from "node:crypto";
import { localPool } from "../../src/database/database";
import { phase1Pool } from "../../src/database/phase1/connection";
import { Phase1Inventory } from "../../src/inventory/phase1";

// Minimal SQL doubles exercise the adapter on PostgreSQL. These are not the
// team's installation scripts. Never create them in a persistent database.
const disposable =
  process.env.ENAB_FRESH_DB === "1" && process.env.NODE_ENV === "test";
(disposable ? describe : describe.skip)("v2.1 adapter boundary", () => {
  const owner = localPool(true);
  const pool = phase1Pool({
    ...process.env,
    ENAB_DATABASE_URL:
      "postgresql://enab_app:" +
      encodeURIComponent(process.env.API_PASSWORD!) +
      "@127.0.0.1:55439/enab_local",
    ENAB_DATABASE_CA_FILE: undefined,
  });
  const service = new Phase1Inventory(pool);
  const actor = randomUUID(),
    shop = randomUUID(),
    sku = randomUUID();
  const identity = {
    issuer: "fixture",
    subject: "buyer",
    expiresAt: new Date(Date.now() + 60000),
  };
  const body = {
    source: "buy_now" as const,
    shop_id: shop,
    items: [{ sku_id: sku, price: 259000, qty: 1 }],
    delivery: "standard",
    method: "cod",
    recipient: {
      name: "Test",
      phone: "0000000000",
      address: "Test",
      city: "Test",
    },
    shipping: 25000,
    discount: 25900,
    total: 258100,
  };
  beforeAll(async () => {
    await owner.query(`
 CREATE SCHEMA enab;
 CREATE TABLE enab.account(id uuid primary key,status text, closed_at timestamptz);
 CREATE TABLE enab.account_identity(account_id uuid,issuer text,subject text,disabled_at timestamptz);
 CREATE TABLE enab.sku(id uuid,shop_id uuid,stock int,held int);
 CREATE TABLE enab.sales_order(id uuid primary key,buyer_id uuid,shop_id uuid,request_key text,total bigint,subtotal bigint,currency text,status text);
 CREATE TABLE enab.order_item(order_id uuid,shop_id uuid,line_total bigint);
 CREATE FUNCTION enab.has_permission(uuid,text,uuid) RETURNS boolean LANGUAGE sql AS $$
 SELECT $1=current_setting('enab.actor_id')::uuid AND (($2='stock.manage' AND $3='${shop}') OR ($2='order.place' AND $3=$1))
 $$;
 CREATE FUNCTION enab.place_order(k text,q jsonb,expiry timestamptz) RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER AS $$
 DECLARE oid uuid:=gen_random_uuid();
 BEGIN
 IF expiry<=clock_timestamp() THEN RAISE EXCEPTION 'expired'; END IF;
 INSERT INTO enab.sales_order VALUES(oid,current_setting('enab.actor_id')::uuid,(q->>'shop_id')::uuid,k,(q->>'total')::bigint,259000,'VND','pending');
 INSERT INTO enab.order_item VALUES(oid,(q->>'shop_id')::uuid,CASE WHEN k='bad-line' THEN 1 ELSE 259000 END);
 RETURN oid; END $$;
 INSERT INTO enab.account VALUES('${actor}','active',null);
 INSERT INTO enab.account_identity VALUES('${actor}','fixture','buyer',null);
 INSERT INTO enab.sku VALUES('${sku}','${shop}',13,3);
 GRANT USAGE ON SCHEMA enab TO enab_app;
 GRANT SELECT ON ALL TABLES IN SCHEMA enab TO enab_app;
 GRANT UPDATE(status) ON enab.account TO enab_app;
 GRANT UPDATE(disabled_at) ON enab.account_identity TO enab_app;`);
  });
  afterAll(async () => {
    await Promise.all([owner.end(), pool.end()]);
  });
  it("maps the authenticated identity, scopes the actor and counts available stock", async () => {
    expect(await service.stock(identity, sku)).toEqual({
      id: sku,
      available: 10,
    });
    expect(
      (
        await pool.query(
          "SELECT nullif(current_setting('enab.actor_id',true),'') AS actor",
        )
      ).rows[0].actor,
    ).toBeNull();
    await expect(
      service.stock({ ...identity, subject: "unknown" }, sku),
    ).rejects.toMatchObject({ status: 403 });
    await expect(
      service.stock({ ...identity, expiresAt: new Date(0) }, sku),
    ).rejects.toMatchObject({ status: 401 });
  });
  it("uses the SQL procedure and rolls back inconsistent lines", async () => {
    await expect(
      service.placeConfirmed(identity, "ok", body, 600),
    ).resolves.toMatchObject({ total: "258100", status: "pending" });
    await expect(
      service.placeConfirmed(identity, "bad-line", body, 600),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      (await owner.query("SELECT request_key FROM enab.sales_order")).rows,
    ).toEqual([{ request_key: "ok" }]);
    expect((await owner.query("SELECT stock,held FROM enab.sku")).rows).toEqual(
      [{ stock: 13, held: 3 }],
    );
  });
});
