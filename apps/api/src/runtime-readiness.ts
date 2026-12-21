import type { Pool } from "pg";

// Auth sessions and business data must share the configured Supabase database.
// A schema_version row alone cannot prove that login can complete.
export async function requireAuthDatabase(pool: Pick<Pool, "query">) {
  const result = await pool.query(`WITH required(signature) AS (VALUES
    ('enab.bind_auth_account(text,text,text,text)'),
    ('enab.auth_session_deadline(uuid,uuid)'))
    SELECT signature FROM required WHERE to_regprocedure(signature) IS NULL
      OR NOT coalesce(has_function_privilege(current_user,to_regprocedure(signature),'EXECUTE'),false)`);
  if (result.rows.length)
    throw new Error(
      "Auth database is not ready. Use the database of the configured Supabase Auth project and apply auth_access.sql/auth_session_lifetime.sql.",
    );
}
export async function requireRuntimeDatabase(pool: Pick<Pool, "query">) {
  await requireAuthDatabase(pool);
  await requireFulfilmentDatabase(pool);
  await requireBuyerDatabase(pool);
  const result =
    await pool.query(`WITH required(table_name,column_name) AS (VALUES
    ('manual_finance_proof','body'),('manual_shipment_proof','body'),('listing','assistance_revision'),('draft_grant','grant_days'),('workspace_file','body'),('content','workspace_status'),('sales_order','policy_snapshot'),('listing','draft_data'),('product','workspace_request_key'),('account','phone_e164'),('account','preferences'),('address','is_default'),
    ('payment_method','removed_at'),('notification_preference','enabled'),
    ('claim','public_summary'),('claim','assigned_to'),('ticket','target_type'),
    ('ticket','target_id'),('verification_evidence','body'),
    ('checkout_quote','snapshot'),('sales_order','checkout_quote_id'),('manual_order_proof','body'))
    SELECT r.* FROM required r WHERE NOT EXISTS(SELECT FROM information_schema.columns c
     WHERE c.table_schema='enab' AND c.table_name=r.table_name AND c.column_name=r.column_name)`);
  if (result.rows.length)
    throw new Error(
      "Business database is not ready. Apply the account, verification and checkout extensions before starting the API.",
    );
  await pool.query(
    "SELECT enab.auth_session_deadline('00000000-0000-4000-8000-000000000000'::uuid,'00000000-0000-4000-8000-000000000000'::uuid)",
  );
  const checkout =
    await pool.query(`SELECT 'commerce dependencies' AS missing WHERE
    NOT has_function_privilege(current_user,'enab.can_assist_cart(uuid,uuid)','EXECUTE')
    OR NOT has_table_privilege(current_user,'enab.cart_invite','SELECT')
    OR NOT has_table_privilege(current_user,'enab.payment','SELECT')
    OR NOT has_table_privilege(current_user,'enab.checkout_quote','INSERT')`);
  if (checkout.rows.length)
    throw new Error(
      "Business database is not ready. Apply the checkout runtime grants before starting the API.",
    );
}

export async function requireFulfilmentDatabase(pool: Pick<Pool, "query">) {
  const result = await pool.query(`WITH required(signature) AS (VALUES
 ('enab.command_seller_order(uuid,text,text,text,text,text,uuid)'),
 ('enab.submit_manual_order_proof(uuid,uuid,text,bigint,text,timestamp with time zone,text,text,text,bytea)'),
 ('enab.decide_manual_order_proof(uuid,text,text)'),('enab.can_review_manual_order(uuid,uuid)'),
 ('enab.dispatch_order_notifications(integer)'),('enab.tag_order_notifications(uuid)'))
 SELECT signature FROM required WHERE to_regprocedure(signature) IS NULL OR NOT coalesce(has_function_privilege(current_user,to_regprocedure(signature),'EXECUTE'),false)`);
  if (result.rows.length)
    throw Error("Manual fulfilment database functions/grants are not ready.");
  const grants =
    await pool.query(`SELECT 'manual fulfilment read grants' AS missing WHERE
    NOT coalesce(has_table_privilege(current_user,to_regclass('enab.manual_order_proof'),'SELECT'),false)
    OR EXISTS(SELECT FROM (VALUES ('id'),('order_id'),('carrier'),('tracking_no'),('status')) c(name)
      WHERE NOT has_column_privilege(current_user,'enab.shipment',c.name,'SELECT'))`);
  if (grants.rows.length)
    throw Error("Manual fulfilment read grants are not ready.");
}

export async function requireBuyerDatabase(pool: Pick<Pool, "query">) {
  const r =
    await pool.query(`WITH required(signature) AS(VALUES('enab.buyer_delivered(uuid)'),('enab.buyer_case_command(text,uuid,uuid,jsonb,text,bytea)'),('enab.buyer_submit_review(uuid,integer,integer,text)'))
 SELECT signature FROM required WHERE to_regprocedure(signature) IS NULL OR NOT coalesce(has_function_privilege(current_user,to_regprocedure(signature),'EXECUTE'),false)`);
  if (r.rows.length)
    throw Error("Buyer after-sales migration/functions are not ready.");
  const grants = await pool.query(
    `SELECT 'buyer grants' AS missing WHERE EXISTS(SELECT FROM (VALUES('return_case'),('refund'),('after_sale_event')) t(name) WHERE NOT coalesce(has_table_privilege(current_user,to_regclass('enab.'||t.name),'SELECT'),false))`,
  );
  if (grants.rows.length)
    throw Error("Buyer after-sales runtime read grants are not ready.");
}
