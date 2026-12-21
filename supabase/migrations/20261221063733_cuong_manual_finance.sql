-- Manual bookkeeping only. This migration never initiates a bank transfer.
SET LOCAL lock_timeout='5s';
CREATE TABLE enab.manual_finance_proof(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),shop_id uuid NOT NULL REFERENCES enab.shop(id),
 submitted_by uuid NOT NULL REFERENCES enab.account(id),request_key uuid NOT NULL,request_hash text NOT NULL,
 kind text NOT NULL CHECK(kind IN('destination','entry','settlement','payout')),
 settlement_id uuid REFERENCES enab.settlement(id),order_id uuid REFERENCES enab.sales_order(id),
 source_entry_id uuid REFERENCES enab.ledger_entry(id),refund_id uuid REFERENCES enab.refund(id),
 destination_id uuid REFERENCES enab.payout_account(id),payout_id uuid REFERENCES enab.payout(id),
 entry_kind text CHECK(entry_kind IN('sale','fee','refund','adjustment')),amount bigint NOT NULL,
 reference text NOT NULL CHECK(length(btrim(reference)) BETWEEN 1 AND 150),
 note text NOT NULL CHECK(length(btrim(note)) BETWEEN 3 AND 2000),occurred_at timestamptz NOT NULL,
 file_name text NOT NULL,mime_type text NOT NULL CHECK(mime_type IN('image/webp','application/pdf')),
 body bytea NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2097152),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','approved','rejected')),
 submitted_at timestamptz NOT NULL DEFAULT clock_timestamp(),reviewed_by uuid REFERENCES enab.account(id),reviewed_at timestamptz,decision_reason text,
 UNIQUE(submitted_by,request_key),CHECK(reviewed_by IS NULL OR reviewed_by<>submitted_by)
);
CREATE INDEX finance_proof_shop ON enab.manual_finance_proof(shop_id,submitted_at DESC);
CREATE UNIQUE INDEX payout_manual_reference ON enab.payout(provider,external_ref) WHERE external_ref IS NOT NULL;
ALTER TABLE enab.manual_finance_proof ENABLE ROW LEVEL SECURITY;
CREATE POLICY finance_proof_read ON enab.manual_finance_proof FOR SELECT TO enab_app USING(
 enab.has_permission(enab.api_actor(),'finance.read',shop_id) OR enab.has_permission(enab.api_actor(),'finance.review'));
CREATE POLICY finance_proof_insert ON enab.manual_finance_proof FOR INSERT TO enab_app WITH CHECK(
 submitted_by=enab.api_actor() AND status='submitted' AND reviewed_by IS NULL AND reviewed_at IS NULL AND decision_reason IS NULL AND EXISTS(SELECT FROM enab.shop s WHERE s.id=shop_id AND s.owner_id=enab.api_actor()) AND enab.has_permission(enab.api_actor(),'finance.read',shop_id));
GRANT SELECT,INSERT ON enab.manual_finance_proof TO enab_app;
GRANT SELECT ON enab.settlement,enab.settlement_total,enab.ledger_entry,enab.payout,enab.expense TO enab_app;

CREATE FUNCTION enab.seller_open_settlement(p_id uuid,p_shop uuid,p_from date,p_to date) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
DECLARE old settlement;actor uuid:=api_actor();
BEGIN
 PERFORM FROM shop WHERE id=p_shop AND owner_id=actor AND has_permission(actor,'finance.read',p_shop) FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Owner only' USING ERRCODE='42501';END IF;
 IF p_from IS NULL OR p_to IS NULL OR p_to<=p_from OR p_to>(clock_timestamp() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date OR p_to-p_from>366 THEN RAISE EXCEPTION 'Invalid closed period' USING ERRCODE='22023';END IF;
 SELECT * INTO old FROM settlement WHERE id=p_id;
 IF FOUND THEN IF old.shop_id<>p_shop OR old.starts_on<>p_from OR old.ends_on<>p_to THEN RAISE EXCEPTION 'Request key reused';END IF;RETURN old.id;END IF;
 INSERT INTO settlement(id,shop_id,starts_on,ends_on,status)VALUES(p_id,p_shop,p_from,p_to,'open');RETURN p_id;
END $fn$;
CREATE FUNCTION enab.seller_request_payout(p_id uuid,p_settlement uuid,p_destination uuid) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
DECLARE s settlement;v bigint;old payout;actor uuid:=api_actor();
BEGIN
 SELECT * INTO STRICT s FROM settlement WHERE id=p_settlement FOR UPDATE;
 IF NOT has_permission(actor,'finance.read',s.shop_id) OR NOT EXISTS(SELECT FROM shop WHERE id=s.shop_id AND owner_id=actor) THEN RAISE EXCEPTION 'Owner only' USING ERRCODE='42501';END IF;
 SELECT * INTO old FROM payout WHERE settlement_id=s.id;
 IF FOUND THEN IF old.destination_id<>p_destination THEN RAISE EXCEPTION 'Existing payout must be reconciled first';END IF;RETURN old.id;END IF;
 IF s.status<>'approved' THEN RAISE EXCEPTION 'Unapproved settlement';END IF;
 SELECT net_vnd INTO STRICT v FROM settlement_total WHERE id=s.id;
 INSERT INTO payout(id,settlement_id,shop_id,destination_id,request_key,amount,status,provider)VALUES(p_id,s.id,s.shop_id,p_destination,p_id::text,v,'pending','manual_recording');
 RETURN p_id;
END $fn$;
CREATE FUNCTION enab.seller_decide_finance(p_id uuid,p_decision text,p_reason text,p_expected_recipient text DEFAULT NULL) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $fn$
DECLARE f manual_finance_proof;s settlement;o sales_order;pay payout;dest payout_account;original ledger_entry;ref refund;v bigint;actor uuid:=api_actor();entry_source text;
BEGIN
 IF NOT has_permission(actor,'finance.review') THEN RAISE EXCEPTION 'Finance reviewer only' USING ERRCODE='42501';END IF;
 SELECT * INTO STRICT f FROM manual_finance_proof WHERE id=p_id FOR UPDATE;
 IF f.submitted_by=actor OR EXISTS(SELECT FROM shop WHERE id=f.shop_id AND owner_id=actor) THEN RAISE EXCEPTION 'Independent reviewer required' USING ERRCODE='42501';END IF;
 IF p_decision NOT IN('approved','rejected') OR length(btrim(p_reason)) NOT BETWEEN 3 AND 2000 THEN RAISE EXCEPTION 'Invalid decision';END IF;
 IF f.status<>'submitted' THEN IF f.status=p_decision AND f.reviewed_by=actor AND f.decision_reason=p_reason THEN RETURN f.id;END IF;RAISE EXCEPTION 'Already decided';END IF;
 IF p_decision='approved' THEN
  IF f.occurred_at>clock_timestamp()+interval '5 minutes' THEN RAISE EXCEPTION 'Future evidence';END IF;
  IF f.kind='destination' THEN
   SELECT * INTO STRICT dest FROM payout_account WHERE id=f.destination_id AND shop_id=f.shop_id FOR UPDATE;
   IF p_expected_recipient IS NULL OR dest.recipient_ref<>p_expected_recipient THEN RAISE EXCEPTION 'Destination changed';END IF;
   UPDATE payout_account SET verified_at=clock_timestamp() WHERE id=dest.id;
  ELSE
   SELECT * INTO STRICT s FROM settlement WHERE id=f.settlement_id AND shop_id=f.shop_id FOR UPDATE;
   IF f.kind='entry' THEN
    IF s.status NOT IN('open','disputed') THEN RAISE EXCEPTION 'Period is closed';END IF;
    SELECT * INTO STRICT o FROM sales_order WHERE id=f.order_id AND shop_id=f.shop_id;
    IF f.entry_kind='sale' THEN
     IF o.status<>'completed' OR (o.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date<s.starts_on OR (o.completed_at AT TIME ZONE 'Asia/Ho_Chi_Minh')::date>=s.ends_on OR NOT EXISTS(SELECT FROM payment WHERE order_id=o.id AND status='succeeded' AND amount=o.total) OR f.amount<>o.subtotal-o.discount THEN RAISE EXCEPTION 'Sale must match completed collected merchandise';END IF;
     entry_source:='sale:'||o.id;
    ELSIF f.entry_kind='refund' THEN
     SELECT * INTO STRICT ref FROM refund WHERE id=f.refund_id AND order_id=o.id AND status='succeeded';
     IF f.amount>=0 OR -f.amount>ref.amount THEN RAISE EXCEPTION 'Refund exceeds actual settlement';END IF;
     entry_source:='refund:'||ref.id;
    ELSIF f.entry_kind='fee' THEN
     IF f.amount>=0 THEN RAISE EXCEPTION 'Fee must be negative';END IF;
     entry_source:='fee:'||f.shop_id||':'||f.reference;
    ELSIF f.entry_kind='adjustment' THEN
     SELECT * INTO STRICT original FROM ledger_entry WHERE id=f.source_entry_id AND shop_id=f.shop_id AND order_id=o.id;
     IF f.amount=0 THEN RAISE EXCEPTION 'Zero adjustment';END IF;
     entry_source:='adjustment:'||f.shop_id||':'||f.reference;
    ELSE RAISE EXCEPTION 'Invalid entry kind';END IF;
    INSERT INTO ledger_entry(settlement_id,shop_id,order_id,source_key,kind,amount,reason)VALUES(s.id,f.shop_id,o.id,entry_source,f.entry_kind,f.amount,f.note||' [proof '||f.id||']');
   ELSIF f.kind='settlement' THEN
    SELECT net_vnd INTO STRICT v FROM settlement_total WHERE id=s.id;
    IF s.status NOT IN('open','disputed') OR v IS DISTINCT FROM f.amount OR NOT EXISTS(SELECT FROM ledger_entry WHERE settlement_id=s.id) OR EXISTS(SELECT FROM manual_finance_proof WHERE settlement_id=s.id AND kind='entry' AND status='submitted') THEN RAISE EXCEPTION 'Review all entries and exact total first';END IF;
    UPDATE settlement SET status='approved',approved_by=actor,approved_at=clock_timestamp() WHERE id=s.id;
   ELSIF f.kind='payout' THEN
    SELECT * INTO STRICT pay FROM payout WHERE id=f.payout_id AND settlement_id=s.id AND shop_id=f.shop_id FOR UPDATE;
    IF pay.status<>'pending' OR pay.amount<>f.amount OR f.occurred_at<pay.updated_at THEN RAISE EXCEPTION 'Payout not reconciled';END IF;
    UPDATE payout SET status='succeeded',external_ref=f.reference,paid_at=f.occurred_at,updated_at=clock_timestamp() WHERE id=pay.id;
    UPDATE settlement SET status='paid',closed_at=clock_timestamp() WHERE id=s.id;
   ELSE RAISE EXCEPTION 'Unknown proof';END IF;
  END IF;
 END IF;
 UPDATE manual_finance_proof SET status=p_decision,reviewed_by=actor,reviewed_at=clock_timestamp(),decision_reason=p_reason WHERE id=f.id;
 INSERT INTO audit_event(actor_id,action,entity_type,entity_id,correlation_id,result,shop_id,reason)VALUES(actor,'workspace.finance.'||p_decision,'manual_finance_proof',f.id,gen_random_uuid(),'ok',f.shop_id,p_reason);
 RETURN f.id;
END $fn$;
REVOKE ALL ON FUNCTION enab.seller_open_settlement(uuid,uuid,date,date),enab.seller_request_payout(uuid,uuid,uuid),enab.seller_decide_finance(uuid,text,text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.seller_open_settlement(uuid,uuid,date,date),enab.seller_request_payout(uuid,uuid,uuid),enab.seller_decide_finance(uuid,text,text,text) TO enab_app;
