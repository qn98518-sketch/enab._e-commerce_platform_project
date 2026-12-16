-- Local compatibility layer based on the 16 Dec 2026 specification.
-- Apply in one transaction after the supplied v2.0 baseline.
SET LOCAL search_path = enab, pg_catalog;
DO $$ BEGIN
 IF NOT EXISTS(SELECT FROM schema_version WHERE version='2.0') THEN RAISE EXCEPTION 'Requires enab 2.0'; END IF;
END $$;

ALTER TABLE voucher ADD COLUMN title text, ADD COLUMN created_by uuid REFERENCES account,
 ADD COLUMN published_at timestamptz, ADD COLUMN suspended_reason text;
UPDATE voucher SET title=code, published_at=CASE WHEN enabled THEN starts_at END;
ALTER TABLE voucher ALTER COLUMN title SET NOT NULL, ALTER COLUMN enabled SET DEFAULT false,
 ADD CHECK(btrim(title)<>''), ADD CHECK(NOT enabled OR (published_at IS NOT NULL AND suspended_reason IS NULL));
INSERT INTO permissions VALUES ('voucher.shop','owner','Quản lý mã của shop'),('voucher.platform','system','Quản lý mã của sàn');
INSERT INTO role_permissions VALUES ('seller_owner','voucher.shop','owner'),('admin','voucher.platform','system');

CREATE FUNCTION actor() RETURNS uuid LANGUAGE sql STABLE AS $$
 SELECT nullif(current_setting('enab.actor_id',true),'')::uuid
$$;

CREATE FUNCTION check_offer() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE offer voucher; admin_ok boolean := has_permission(actor(),'voucher.platform',null);
BEGIN
 IF TG_TABLE_NAME='voucher_sku' THEN
   IF TG_OP='UPDATE' THEN RAISE EXCEPTION 'Replace draft SKU rows explicitly'; END IF;
   SELECT * INTO STRICT offer FROM voucher WHERE id=CASE WHEN TG_OP='DELETE' THEN OLD.voucher_id ELSE NEW.voucher_id END FOR UPDATE;
   IF offer.published_at IS NOT NULL OR offer.suspended_reason IS NOT NULL OR
      NOT (CASE WHEN offer.shop_id IS NULL THEN admin_ok ELSE has_permission(actor(),'voucher.shop',offer.shop_id) END)
      THEN RAISE EXCEPTION 'SKU scope locked'; END IF;
   IF TG_OP='DELETE' THEN RETURN OLD; END IF;
   RETURN NEW;
 END IF;
 IF TG_OP='UPDATE' THEN
  IF NEW.created_by IS DISTINCT FROM OLD.created_by OR
    (OLD.published_at IS NOT NULL AND
      (to_jsonb(OLD)-ARRAY['updated_at','enabled','suspended_reason']) IS DISTINCT FROM
      (to_jsonb(NEW)-ARRAY['updated_at','enabled','suspended_reason'])) THEN RAISE EXCEPTION 'Published voucher is immutable'; END IF;
  IF NEW.suspended_reason IS DISTINCT FROM OLD.suspended_reason THEN
    IF NOT admin_ok OR NEW.enabled OR (NEW.suspended_reason IS NOT NULL AND btrim(NEW.suspended_reason)='') OR
       (to_jsonb(OLD)-ARRAY['updated_at','enabled','suspended_reason']) IS DISTINCT FROM
       (to_jsonb(NEW)-ARRAY['updated_at','enabled','suspended_reason']) THEN RAISE EXCEPTION 'Invalid suspension'; END IF;
    RETURN NEW;
  END IF;
 ELSE
  NEW.created_by:=actor();
 END IF;
 IF NEW.suspended_reason IS NOT NULL OR NOT (CASE WHEN NEW.shop_id IS NULL THEN admin_ok ELSE has_permission(actor(),'voucher.shop',NEW.shop_id) END)
    THEN RAISE EXCEPTION 'Voucher access denied'; END IF;
 IF NEW.enabled AND NEW.published_at IS NULL THEN NEW.published_at:=clock_timestamp(); END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER offer_write BEFORE INSERT OR UPDATE ON voucher FOR EACH ROW EXECUTE FUNCTION check_offer();
CREATE TRIGGER offer_items BEFORE INSERT OR UPDATE OR DELETE ON voucher_sku FOR EACH ROW EXECUTE FUNCTION check_offer();

CREATE FUNCTION usage_limit() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE v voucher; used bigint; spent numeric; personal bigint;
BEGIN
 SELECT * INTO STRICT v FROM voucher WHERE id=NEW.voucher_id FOR UPDATE;
 IF TG_OP='UPDATE' THEN
   IF (NEW.order_id,NEW.voucher_id,NEW.buyer_id,NEW.amount) IS DISTINCT FROM (OLD.order_id,OLD.voucher_id,OLD.buyer_id,OLD.amount)
   OR OLD.status<>'held' OR NEW.status NOT IN ('released','redeemed') THEN RAISE EXCEPTION 'Invalid voucher transition'; END IF;
   RETURN NEW;
 END IF;
 IF NOT v.enabled OR clock_timestamp()<v.starts_at OR clock_timestamp()>=v.ends_at OR NEW.status<>'held' THEN RAISE EXCEPTION 'Voucher unavailable'; END IF;
 SELECT count(*),coalesce(sum(amount),0),count(*) FILTER(WHERE buyer_id=NEW.buyer_id) INTO used,spent,personal
 FROM voucher_use WHERE voucher_id=v.id AND status IN ('held','redeemed');
 IF used>=v.max_uses OR personal>=v.per_user_limit OR spent+NEW.amount>v.budget_vnd OR NEW.amount>v.max_discount OR NOT EXISTS
 (SELECT FROM sales_order WHERE id=NEW.order_id AND discount=NEW.amount AND (v.shop_id IS NULL OR shop_id=v.shop_id)) THEN RAISE EXCEPTION 'Voucher limit exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER voucher_limit BEFORE INSERT OR UPDATE ON voucher_use FOR EACH ROW EXECUTE FUNCTION usage_limit();

CREATE FUNCTION guard_quantity() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE line order_item; used bigint;
BEGIN
 SELECT * INTO STRICT line FROM order_item WHERE id=NEW.item_id FOR UPDATE;
 IF TG_OP='UPDATE' AND OLD.item_id<>NEW.item_id THEN RAISE EXCEPTION 'Line cannot change'; END IF;
 IF TG_TABLE_NAME='shipment_item' THEN
   SELECT coalesce(sum(quantity),0) INTO used FROM shipment_item WHERE item_id=line.id AND (TG_OP='INSERT' OR shipment_id<>NEW.shipment_id);
 ELSE
   IF NEW.status='rejected' THEN RETURN NEW; END IF;
   SELECT coalesce(sum(quantity),0) INTO used FROM return_case WHERE item_id=line.id AND status<>'rejected' AND id<>NEW.id;
 END IF;
 IF used+NEW.quantity>line.quantity THEN RAISE EXCEPTION 'Line quantity exceeded'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER parcel_limit BEFORE INSERT OR UPDATE ON shipment_item FOR EACH ROW EXECUTE FUNCTION guard_quantity();
CREATE TRIGGER return_limit BEFORE INSERT OR UPDATE ON return_case FOR EACH ROW EXECUTE FUNCTION guard_quantity();

CREATE FUNCTION guard_refund() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE pay payment; item order_item; rc return_case; used numeric; per_case numeric; net numeric;
BEGIN
 IF TG_OP='UPDATE' AND ((OLD.order_id,OLD.payment_id,OLD.case_id,OLD.request_key,OLD.amount) IS DISTINCT FROM
 (NEW.order_id,NEW.payment_id,NEW.case_id,NEW.request_key,NEW.amount) OR (OLD.status<>'pending' AND OLD.status<>NEW.status))
 THEN RAISE EXCEPTION 'Invalid refund change'; END IF;
 IF NEW.status='failed' THEN RETURN NEW; END IF;
 SELECT * INTO STRICT pay FROM payment WHERE id=NEW.payment_id AND status='succeeded' FOR UPDATE;
 SELECT coalesce(sum(amount),0) INTO used FROM refund WHERE payment_id=pay.id AND id<>NEW.id AND status IN ('pending','succeeded');
 IF used+NEW.amount>pay.amount THEN RAISE EXCEPTION 'Captured amount exceeded'; END IF;
 IF NEW.case_id IS NULL THEN
   IF NOT EXISTS (SELECT FROM sales_order WHERE id=NEW.order_id AND status='cancelled') THEN RAISE EXCEPTION 'Cancellation required'; END IF;
   RETURN NEW;
 END IF;
 SELECT * INTO STRICT rc FROM return_case WHERE id=NEW.case_id AND status IN ('approved','received','closed');
 IF rc.requested_resolution='return' AND rc.received_at IS NULL THEN RAISE EXCEPTION 'Receipt required'; END IF;
 SELECT * INTO STRICT item FROM order_item WHERE id=rc.item_id FOR UPDATE;
 IF EXISTS(SELECT FROM sales_order o WHERE o.id=item.order_id AND o.discount>0 AND
    (SELECT sum(coalesce(allocated_discount,0)) FROM order_item WHERE order_id=o.id) IS DISTINCT FROM o.discount)
 THEN RAISE EXCEPTION 'Reconcile discount allocation first'; END IF;
 net:=item.line_total-coalesce(item.allocated_discount,0);
 SELECT coalesce(sum(f.amount),0),coalesce(sum(f.amount) FILTER(WHERE c.id=rc.id),0) INTO used,per_case
 FROM refund f JOIN return_case c ON c.id=f.case_id WHERE c.item_id=item.id AND f.id<>NEW.id AND f.status IN ('pending','succeeded');
 IF used+NEW.amount>net OR per_case+NEW.amount>ceil(net*rc.quantity/item.quantity) THEN RAISE EXCEPTION 'Refund above discounted line limit'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER refund_limit BEFORE INSERT OR UPDATE ON refund FOR EACH ROW EXECUTE FUNCTION guard_refund();

CREATE FUNCTION guard_period() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 PERFORM pg_advisory_xact_lock(hashtext(NEW.shop_id::text));
 IF TG_OP='UPDATE' AND (OLD.shop_id<>NEW.shop_id OR OLD.status='paid' OR (OLD.status='approved' AND NEW.status<>'paid') OR
 (OLD.starts_on,OLD.ends_on) IS DISTINCT FROM (NEW.starts_on,NEW.ends_on)) THEN RAISE EXCEPTION 'Closed period'; END IF;
 IF EXISTS(SELECT FROM settlement WHERE shop_id=NEW.shop_id AND id<>NEW.id AND starts_on<NEW.ends_on AND ends_on>NEW.starts_on)
 THEN RAISE EXCEPTION 'Period overlap'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER period_lock BEFORE INSERT OR UPDATE ON settlement FOR EACH ROW EXECUTE FUNCTION guard_period();
CREATE FUNCTION guard_ledger() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF TG_OP<>'INSERT' OR NOT EXISTS(SELECT FROM settlement WHERE id=NEW.settlement_id AND status IN ('open','disputed') FOR UPDATE)
 THEN RAISE EXCEPTION 'Ledger is append only in open periods'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER immutable_entries BEFORE INSERT OR UPDATE OR DELETE ON ledger_entry FOR EACH ROW EXECUTE FUNCTION guard_ledger();
CREATE FUNCTION guard_payout() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF TG_OP='UPDATE' AND ((NEW.settlement_id,NEW.destination_id,NEW.request_key,NEW.amount) IS DISTINCT FROM (OLD.settlement_id,OLD.destination_id,OLD.request_key,OLD.amount)
 OR OLD.status='succeeded') THEN RAISE EXCEPTION 'Invalid payout change'; END IF;
 PERFORM FROM settlement WHERE id=NEW.settlement_id AND status='approved' AND approved_at IS NOT NULL FOR UPDATE;
 IF NOT FOUND OR NOT EXISTS(SELECT FROM payout_account WHERE id=NEW.destination_id AND shop_id=NEW.shop_id AND verified_at IS NOT NULL)
 OR NEW.amount IS DISTINCT FROM (SELECT net_vnd FROM settlement_total WHERE id=NEW.settlement_id)
 THEN RAISE EXCEPTION 'Check settlement approval, destination and amount'; END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER payout_check BEFORE INSERT OR UPDATE ON payout FOR EACH ROW EXECUTE FUNCTION guard_payout();
