-- Business B2B: separate capability/grant/offer; never inferred from B2C or inclusion claims.
BEGIN;
CREATE TABLE enab.b2b_policy(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),title text NOT NULL,data jsonb NOT NULL,
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','submitted','approved','rejected','needs_info','active','hidden')),
 revision integer NOT NULL DEFAULT 0,created_by uuid NOT NULL REFERENCES enab.account,updated_by uuid NOT NULL DEFAULT enab.api_actor() REFERENCES enab.account,submitted_by uuid REFERENCES enab.account,
 reviewed_by uuid REFERENCES enab.account,reason text,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(reviewed_by IS NULL OR (reviewed_by<>created_by AND reviewed_by<>updated_by AND reviewed_by IS DISTINCT FROM submitted_by)));
CREATE TABLE enab.b2b_assessment(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),shop_id uuid NOT NULL REFERENCES enab.shop,
 capability text NOT NULL,sku_ids uuid[] NOT NULL CHECK(cardinality(sku_ids)>0),
 data jsonb NOT NULL,gates jsonb NOT NULL DEFAULT '{}' CHECK(jsonb_typeof(gates)='object'),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','needs_info','approved','rejected')),
 revision integer NOT NULL DEFAULT 0,submitted_by uuid NOT NULL REFERENCES enab.account,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE enab.b2b_grant(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),assessment_id uuid NOT NULL REFERENCES enab.b2b_assessment,
 shop_id uuid NOT NULL REFERENCES enab.shop,policy_id uuid NOT NULL REFERENCES enab.b2b_policy,
 capability text NOT NULL,sku_ids uuid[] NOT NULL,status text NOT NULL DEFAULT 'pilot' CHECK(status IN('pilot','active','restricted','suspended','revoked')),
 expires_at timestamptz NOT NULL,granted_by uuid NOT NULL REFERENCES enab.account,
 reason text NOT NULL,revision integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(expires_at>created_at));
CREATE UNIQUE INDEX b2b_one_grant ON enab.b2b_grant(shop_id,capability) WHERE status IN('pilot','active','restricted');
CREATE TABLE enab.b2b_offer(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),grant_id uuid NOT NULL REFERENCES enab.b2b_grant,
 shop_id uuid NOT NULL REFERENCES enab.shop,sku_id uuid NOT NULL REFERENCES enab.sku,
 price bigint NOT NULL CHECK(price>0),moq integer NOT NULL CHECK(moq>0),max_lot integer NOT NULL,lead_days integer NOT NULL CHECK(lead_days>0),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','approved','rejected','needs_info','hidden')),
 revision integer NOT NULL DEFAULT 0,submitted_by uuid NOT NULL REFERENCES enab.account,reviewed_by uuid REFERENCES enab.account,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(max_lot>=moq),CHECK(reviewed_by IS NULL OR reviewed_by<>submitted_by));
CREATE TABLE enab.b2b_rfq(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),buyer_id uuid NOT NULL REFERENCES enab.account,
 title text NOT NULL,data jsonb NOT NULL,sku_id uuid REFERENCES enab.sku,quantity integer NOT NULL CHECK(quantity>0),deadline timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','closed','rejected','accepted')),
 revision integer NOT NULL DEFAULT 0,created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE enab.b2b_quote(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),rfq_id uuid NOT NULL REFERENCES enab.b2b_rfq,offer_id uuid NOT NULL REFERENCES enab.b2b_offer,
 shop_id uuid NOT NULL REFERENCES enab.shop,version integer NOT NULL CHECK(version>0),
 quantity integer NOT NULL CHECK(quantity>0),unit_price bigint NOT NULL CHECK(unit_price>0),shipping bigint NOT NULL CHECK(shipping>=0),total bigint GENERATED ALWAYS AS(quantity::bigint*unit_price+shipping) STORED,
 expires_at timestamptz NOT NULL,delivery_at timestamptz NOT NULL,payment_due_at timestamptz NOT NULL,terms text NOT NULL,
 status text NOT NULL DEFAULT 'sent' CHECK(status IN('sent','revision_requested','accepted','rejected','superseded')),
 submitted_by uuid NOT NULL REFERENCES enab.account,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),UNIQUE(rfq_id,shop_id,version));
CREATE TABLE enab.b2b_order(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),quote_id uuid NOT NULL UNIQUE REFERENCES enab.b2b_quote,
 rfq_id uuid NOT NULL UNIQUE REFERENCES enab.b2b_rfq,buyer_id uuid NOT NULL REFERENCES enab.account,shop_id uuid NOT NULL REFERENCES enab.shop,
 sku_id uuid NOT NULL REFERENCES enab.sku,quantity integer NOT NULL CHECK(quantity>0),snapshot jsonb NOT NULL,
 total bigint NOT NULL CHECK(total>0),currency text NOT NULL DEFAULT 'VND' CHECK(currency='VND'),
 payment_due_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'unpaid' CHECK(status IN('unpaid','confirmed','producing','handed_over','delivered','completed','disputed','cancelled')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE TABLE enab.b2b_reservation(
 order_id uuid PRIMARY KEY REFERENCES enab.b2b_order,sku_id uuid NOT NULL REFERENCES enab.sku,
 quantity integer NOT NULL CHECK(quantity>0),expires_at timestamptz NOT NULL,status text NOT NULL DEFAULT 'held' CHECK(status IN('held','released','consumed')));
CREATE TABLE enab.b2b_command(actor_id uuid NOT NULL REFERENCES enab.account,request_key uuid NOT NULL,input jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,request_key));
-- Explicit statements keep security review and Dashboard RLS detection unambiguous.
ALTER TABLE enab.b2b_policy ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_policy FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_policy TO enab_app;
ALTER TABLE enab.b2b_assessment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_assessment FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_assessment TO enab_app;
ALTER TABLE enab.b2b_grant ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_grant FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_grant TO enab_app;
ALTER TABLE enab.b2b_offer ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_offer FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_offer TO enab_app;
ALTER TABLE enab.b2b_rfq ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_rfq FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_rfq TO enab_app;
ALTER TABLE enab.b2b_quote ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_quote FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_quote TO enab_app;
ALTER TABLE enab.b2b_order ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_order FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_order TO enab_app;
ALTER TABLE enab.b2b_reservation ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_reservation FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_reservation TO enab_app;
ALTER TABLE enab.b2b_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_command FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.b2b_command TO enab_app;
CREATE POLICY b2b_policy_read ON enab.b2b_policy FOR SELECT TO enab_app USING(status='active' OR enab.has_permission(enab.api_actor(),'admin.b2b.read'));
CREATE POLICY b2b_policy_write ON enab.b2b_policy FOR ALL TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage')) WITH CHECK(enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE POLICY b2b_assessment_read ON enab.b2b_assessment FOR SELECT TO enab_app USING(submitted_by=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.b2b.read'));
CREATE POLICY b2b_assessment_insert ON enab.b2b_assessment FOR INSERT TO enab_app WITH CHECK(submitted_by=enab.api_actor() AND enab.has_permission(enab.api_actor(),'listing.submit',shop_id));
CREATE POLICY b2b_assessment_update ON enab.b2b_assessment FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE POLICY b2b_grant_read ON enab.b2b_grant FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.read') OR enab.has_permission(enab.api_actor(),'listing.submit',shop_id) OR (status IN('pilot','active') AND expires_at>clock_timestamp()));
CREATE POLICY b2b_grant_write ON enab.b2b_grant FOR ALL TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage')) WITH CHECK(enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE POLICY b2b_offer_read ON enab.b2b_offer FOR SELECT TO enab_app USING(status='approved' OR enab.has_permission(enab.api_actor(),'admin.b2b.read') OR enab.has_permission(enab.api_actor(),'listing.submit',shop_id));
CREATE POLICY b2b_offer_insert ON enab.b2b_offer FOR INSERT TO enab_app WITH CHECK(submitted_by=enab.api_actor() AND enab.has_permission(enab.api_actor(),'listing.submit',shop_id));
CREATE POLICY b2b_offer_update ON enab.b2b_offer FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE POLICY b2b_rfq_read ON enab.b2b_rfq FOR SELECT TO enab_app USING(buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.b2b.read') OR status='open');
CREATE POLICY b2b_rfq_insert ON enab.b2b_rfq FOR INSERT TO enab_app WITH CHECK(buyer_id=enab.api_actor());
CREATE POLICY b2b_rfq_update ON enab.b2b_rfq FOR UPDATE TO enab_app USING(buyer_id=enab.api_actor());
CREATE POLICY b2b_quote_read ON enab.b2b_quote FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'listing.submit',shop_id) OR enab.has_permission(enab.api_actor(),'admin.b2b.read') OR EXISTS(SELECT FROM enab.b2b_rfq r WHERE r.id=rfq_id AND r.buyer_id=enab.api_actor()));
CREATE POLICY b2b_quote_insert ON enab.b2b_quote FOR INSERT TO enab_app WITH CHECK(submitted_by=enab.api_actor() AND enab.has_permission(enab.api_actor(),'listing.submit',shop_id));
CREATE POLICY b2b_quote_update ON enab.b2b_quote FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'listing.submit',shop_id) OR EXISTS(SELECT FROM enab.b2b_rfq r WHERE r.id=rfq_id AND r.buyer_id=enab.api_actor()));
CREATE POLICY b2b_order_read ON enab.b2b_order FOR SELECT TO enab_app USING(buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'listing.submit',shop_id) OR enab.has_permission(enab.api_actor(),'admin.b2b.read'));
CREATE POLICY b2b_order_update ON enab.b2b_order FOR UPDATE TO enab_app USING(buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'listing.submit',shop_id));
CREATE POLICY b2b_order_insert ON enab.b2b_order FOR INSERT TO enab_app WITH CHECK(buyer_id=enab.api_actor());
CREATE POLICY b2b_reservation_read ON enab.b2b_reservation FOR SELECT TO enab_app USING(EXISTS(SELECT FROM enab.b2b_order o WHERE o.id=order_id));
CREATE POLICY b2b_reservation_update ON enab.b2b_reservation FOR UPDATE TO enab_app USING(EXISTS(SELECT FROM enab.b2b_order o WHERE o.id=order_id AND (o.buyer_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'listing.submit',o.shop_id))));
CREATE POLICY b2b_reservation_insert ON enab.b2b_reservation FOR INSERT TO enab_app WITH CHECK(EXISTS(SELECT FROM enab.b2b_order o WHERE o.id=order_id AND o.buyer_id=enab.api_actor()));
CREATE POLICY b2b_command_read ON enab.b2b_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY b2b_command_insert ON enab.b2b_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor());
-- Writes to shared SKU held remain protected by existing stock constraints; checkout sees the same held column.
-- Count across buyers for a grant limit; never expose their order rows.
CREATE FUNCTION enab.b2b_open_order_count(p_grant uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM enab.account a WHERE a.id=enab.api_actor() AND a.status='active' AND a.closed_at IS NULL)
 OR NOT EXISTS(SELECT FROM enab.b2b_grant g WHERE g.id=p_grant AND (
   (g.status IN('pilot','active') AND g.expires_at>clock_timestamp())
   OR enab.has_permission(enab.api_actor(),'admin.b2b.read') OR enab.has_permission(enab.api_actor(),'listing.submit',g.shop_id)))
 THEN RAISE EXCEPTION 'Capability not available' USING ERRCODE='42501'; END IF;
 RETURN (SELECT count(*)::integer FROM enab.b2b_order b JOIN enab.b2b_quote q ON q.id=b.quote_id
   JOIN enab.b2b_offer o ON o.id=q.offer_id WHERE o.grant_id=p_grant AND b.status NOT IN('completed','cancelled'));
END$$;
REVOKE ALL ON FUNCTION enab.b2b_open_order_count(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.b2b_open_order_count(uuid) TO enab_app;
-- A B2B operator may release only overdue unpaid orders; no payment/paid-order authority is added.
CREATE POLICY b2b_order_expiry_update ON enab.b2b_order FOR UPDATE TO enab_app
 USING(status='unpaid' AND payment_due_at<=clock_timestamp() AND enab.has_permission(enab.api_actor(),'admin.b2b.manage'))
 WITH CHECK(status='cancelled' AND enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE POLICY b2b_reservation_expiry_update ON enab.b2b_reservation FOR UPDATE TO enab_app
 USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage') AND EXISTS(SELECT FROM enab.b2b_order o WHERE o.id=order_id AND o.status='unpaid' AND o.payment_due_at<=clock_timestamp()))
 WITH CHECK(status='released' AND enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
COMMIT;
