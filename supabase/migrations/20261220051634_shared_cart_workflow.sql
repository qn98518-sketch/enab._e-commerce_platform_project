-- GC01-GC08. Additive workflow on existing cart/cart_invite; no new tables/users/roles.
SET LOCAL lock_timeout='5s';
ALTER TABLE enab.cart
 ADD COLUMN submitted_revision integer,
 ADD COLUMN review_requested_at timestamptz,
 ADD COLUMN approved_revision integer,
 ADD COLUMN approved_at timestamptz,
 ADD COLUMN approved_by uuid REFERENCES enab.account,
 ADD COLUMN completed_checkout_id uuid,
 ADD COLUMN completed_at timestamptz,
 ADD COLUMN completed_by uuid REFERENCES enab.account,
 ADD CONSTRAINT shared_quote_owner FOREIGN KEY(completed_checkout_id,owner_id) REFERENCES enab.checkout_quote(id,buyer_id),
 ADD CONSTRAINT shared_approval_valid CHECK ((approved_revision IS NULL AND approved_at IS NULL AND approved_by IS NULL) OR (approved_revision IS NOT NULL AND approved_revision=revision AND approved_at IS NOT NULL AND approved_by IS NOT NULL AND approved_by=owner_id AND status IN ('review','completed'))),
 ADD CONSTRAINT shared_completion_valid CHECK (kind<>'shared' OR (status='completed' AND completed_checkout_id IS NOT NULL AND completed_at IS NOT NULL AND completed_by IS NOT NULL AND completed_by=owner_id) OR (status<>'completed' AND completed_checkout_id IS NULL AND completed_at IS NULL AND completed_by IS NULL));
ALTER TABLE enab.cart_invite ADD COLUMN request_key uuid;
CREATE UNIQUE INDEX shared_invite_request ON enab.cart_invite(owner_id,request_key) WHERE request_key IS NOT NULL;
CREATE UNIQUE INDEX shared_invite_cart ON enab.cart_invite(cart_id);
CREATE INDEX shared_invite_owner_time ON enab.cart_invite(owner_id,invited_at DESC);
CREATE INDEX shared_invite_email_time ON enab.cart_invite(lower(email),invited_at DESC);
CREATE INDEX shared_invite_helper_time ON enab.cart_invite(helper_id,invited_at DESC) WHERE helper_id IS NOT NULL;

CREATE OR REPLACE FUNCTION enab.can_assist_cart(p_actor uuid,p_cart uuid) RETURNS boolean
LANGUAGE sql VOLATILE SET search_path=pg_catalog,enab AS $fn$
 SELECT EXISTS(SELECT FROM cart_invite i JOIN cart c ON c.id=i.cart_id AND c.kind='shared' AND c.status='open'
 JOIN account a ON a.id=i.helper_id AND a.status='active'
 WHERE a.id=p_actor AND c.id=p_cart AND i.revoked_at IS NULL
 AND i.accepted_at>=i.invited_at AND i.accepted_at<i.invite_until AND i.accepted_at<=clock_timestamp()
 AND i.expires_at>clock_timestamp() AND has_permission(c.owner_id,'cart.manage',c.owner_id));
$fn$;

CREATE FUNCTION enab.guard_shared_invite() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $fn$
DECLARE actor uuid:=api_actor(); email_now text; cart_state text;
BEGIN
 IF TG_OP='INSERT' THEN
  IF NEW.owner_id IS DISTINCT FROM actor OR NOT has_permission(actor,'cart.manage',actor)
   OR NEW.request_key IS NULL OR NEW.helper_id IS NOT NULL OR NEW.accepted_at IS NOT NULL OR NEW.revoked_at IS NOT NULL
   OR NOT EXISTS(SELECT FROM cart WHERE id=NEW.cart_id AND owner_id=actor AND kind='shared' AND status='open') THEN RAISE EXCEPTION 'Invalid shared invitation owner';END IF;
  NEW.email:=lower(btrim(NEW.email));
  IF NEW.email !~ '^[^[:space:]@]+@[^[:space:]@]+[.][^[:space:]@]+$' OR length(NEW.email)>254
   OR EXISTS(SELECT FROM account WHERE id=actor AND lower(email)=NEW.email) THEN RAISE EXCEPTION 'Invalid distinct recipient';END IF;
  NEW.invited_at:=clock_timestamp();NEW.invite_until:=NEW.invited_at+interval '24 hours';NEW.expires_at:=NEW.invited_at+interval '30 days';
  RETURN NEW;
 END IF;
 IF ROW(NEW.id,NEW.cart_id,NEW.owner_id,NEW.kind,NEW.email,NEW.invited_at,NEW.invite_until,NEW.expires_at,NEW.request_key)
 IS DISTINCT FROM ROW(OLD.id,OLD.cart_id,OLD.owner_id,OLD.kind,OLD.email,OLD.invited_at,OLD.invite_until,OLD.expires_at,OLD.request_key)
 THEN RAISE EXCEPTION 'Invitation identity and expiry are immutable';END IF;
 IF OLD.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Closed invitation cannot change';END IF;
 IF ROW(NEW.accepted_at,NEW.helper_id) IS DISTINCT FROM ROW(OLD.accepted_at,OLD.helper_id) THEN
  SELECT email INTO email_now FROM account WHERE id=actor AND status='active' AND email_verified_at IS NOT NULL;
  SELECT status INTO cart_state FROM cart WHERE id=OLD.cart_id;
  IF OLD.accepted_at IS NOT NULL OR NEW.helper_id IS DISTINCT FROM actor OR actor=OLD.owner_id
   OR email_now IS NULL OR lower(email_now)<>OLD.email OR clock_timestamp()>=OLD.invite_until
   OR cart_state<>'open' OR NEW.revoked_at IS NOT NULL THEN RAISE EXCEPTION 'Only verified invited recipient can accept in time';END IF;
  NEW.accepted_at:=clock_timestamp();
 END IF;
 IF ROW(NEW.revoked_at,NEW.revoked_by,NEW.closed_reason) IS DISTINCT FROM ROW(OLD.revoked_at,OLD.revoked_by,OLD.closed_reason) THEN
  IF actor IS DISTINCT FROM OLD.owner_id OR NEW.revoked_by IS DISTINCT FROM actor OR NEW.revoked_at IS NULL
   OR NEW.closed_reason IS NULL OR NEW.closed_reason NOT IN ('owner_revoked','completed')
   OR NEW.closed_reason='completed' AND NOT EXISTS(SELECT FROM cart WHERE id=OLD.cart_id AND status='completed')
   OR NEW.closed_reason='owner_revoked' AND NOT EXISTS(SELECT FROM cart WHERE id=OLD.cart_id AND status='revoked')
  THEN RAISE EXCEPTION 'Only owner closes shared assistance';END IF;
  NEW.revoked_at:=clock_timestamp();
 END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER shared_invite_guard BEFORE INSERT OR UPDATE ON enab.cart_invite FOR EACH ROW EXECUTE FUNCTION enab.guard_shared_invite();

CREATE FUNCTION enab.guard_shared_cart() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $fn$
DECLARE actor uuid:=api_actor(); invitation cart_invite; own boolean; active_grant boolean;helper boolean;
BEGIN
 IF NEW.kind<>'shared' AND (TG_OP='INSERT' OR OLD.kind<>'shared') THEN RETURN NEW;END IF;
 own:=NEW.owner_id=actor AND has_permission(actor,'cart.manage',actor);
 IF TG_OP='INSERT' THEN
  IF NOT coalesce(own,false) OR NEW.status<>'open' OR NEW.revision<>0 OR NEW.approved_revision IS NOT NULL OR NEW.approved_at IS NOT NULL OR NEW.approved_by IS NOT NULL OR NEW.submitted_revision IS NOT NULL OR NEW.review_requested_at IS NOT NULL OR NEW.completed_checkout_id IS NOT NULL OR NEW.completed_at IS NOT NULL OR NEW.completed_by IS NOT NULL THEN RAISE EXCEPTION 'Invalid new shared cart';END IF;
  RETURN NEW;
 END IF;
 IF ROW(NEW.id,NEW.owner_id,NEW.kind) IS DISTINCT FROM ROW(OLD.id,OLD.owner_id,OLD.kind) THEN RAISE EXCEPTION 'Cart identity is immutable';END IF;
 IF OLD.status IN ('revoked','completed') THEN RAISE EXCEPTION 'Shared cart is closed';END IF;
 SELECT * INTO invitation FROM cart_invite WHERE cart_id=OLD.id FOR SHARE;
 active_grant:=invitation.accepted_at IS NOT NULL AND invitation.revoked_at IS NULL AND invitation.expires_at>clock_timestamp()
  AND EXISTS(SELECT FROM account WHERE id=invitation.helper_id AND status='active')
  AND has_permission(OLD.owner_id,'cart.manage',OLD.owner_id);
 helper:=invitation.helper_id=actor AND active_grant;
 IF NEW.revision IS DISTINCT FROM OLD.revision THEN
  IF OLD.status<>'open' OR NEW.revision<>OLD.revision+1 OR NOT (coalesce(own,false) OR coalesce(helper,false)) THEN RAISE EXCEPTION 'Only active participants edit open shared carts';END IF;
  NEW.approved_revision:=NULL;NEW.approved_at:=NULL;NEW.approved_by:=NULL;
 END IF;
 IF NEW.status IS DISTINCT FROM OLD.status THEN
  IF NEW.status='review' THEN
   IF OLD.status<>'open' OR NOT coalesce(active_grant,false) OR NOT(coalesce(own,false) OR coalesce(helper,false))
    OR NOT EXISTS(SELECT FROM cart_item WHERE cart_id=OLD.id) OR EXISTS(SELECT FROM cart_item WHERE cart_id=OLD.id AND NOT selected)
   THEN RAISE EXCEPTION 'Only nonempty active shared cart can be handed off';END IF;
   NEW.submitted_revision:=OLD.revision;NEW.review_requested_at:=clock_timestamp();NEW.approved_revision:=NULL;NEW.approved_at:=NULL;NEW.approved_by:=NULL;
  ELSIF NEW.status='open' THEN
   IF NOT coalesce(own,false) OR OLD.status<>'review' OR NOT coalesce(active_grant,false) THEN RAISE EXCEPTION 'Only owner reopens active assistance';END IF;
   NEW.submitted_revision:=NULL;NEW.review_requested_at:=NULL;NEW.approved_revision:=NULL;NEW.approved_at:=NULL;NEW.approved_by:=NULL;
  ELSIF NEW.status='revoked' THEN
   IF NOT coalesce(own,false) THEN RAISE EXCEPTION 'Only owner revokes';END IF;
   NEW.approved_revision:=NULL;NEW.approved_at:=NULL;NEW.approved_by:=NULL;
  ELSIF NEW.status='completed' THEN
   IF NOT coalesce(own,false) OR OLD.status<>'review' OR OLD.approved_revision IS DISTINCT FROM OLD.revision
    OR NOT coalesce(active_grant,false) OR NEW.completed_by IS DISTINCT FROM actor
    OR NOT EXISTS(SELECT FROM checkout_quote q WHERE q.id=NEW.completed_checkout_id AND q.buyer_id=actor AND q.placed_at IS NOT NULL)
    OR NOT EXISTS(SELECT FROM sales_order o WHERE o.cart_id=OLD.id AND o.checkout_quote_id=NEW.completed_checkout_id AND o.buyer_id=actor)
   THEN RAISE EXCEPTION 'Only owner finishes a confirmed shared checkout';END IF;
   NEW.completed_at:=clock_timestamp();
  ELSE RAISE EXCEPTION 'Invalid shared state transition';END IF;
 ELSIF ROW(NEW.submitted_revision,NEW.review_requested_at) IS DISTINCT FROM ROW(OLD.submitted_revision,OLD.review_requested_at) THEN
  RAISE EXCEPTION 'Handoff revision changes only on handoff or reopen';
 END IF;
 IF ROW(NEW.approved_revision,NEW.approved_at,NEW.approved_by) IS DISTINCT FROM ROW(OLD.approved_revision,OLD.approved_at,OLD.approved_by) THEN
  IF NOT coalesce(own,false) THEN RAISE EXCEPTION 'Only owner approves';END IF;
  IF NEW.approved_revision IS NOT NULL THEN
   IF NEW.status<>'review' OR OLD.status<>'review' OR NEW.approved_revision IS DISTINCT FROM OLD.revision
    OR NEW.approved_by IS DISTINCT FROM actor OR OLD.submitted_revision IS DISTINCT FROM OLD.revision OR NOT coalesce(active_grant,false)
   THEN RAISE EXCEPTION 'Owner must review the current handoff';END IF;
   NEW.approved_at:=clock_timestamp();
  END IF;
 END IF;
 IF ROW(NEW.completed_checkout_id,NEW.completed_at,NEW.completed_by) IS DISTINCT FROM ROW(OLD.completed_checkout_id,OLD.completed_at,OLD.completed_by)
  AND NEW.status<>'completed' THEN RAISE EXCEPTION 'Completion requires confirmed checkout';END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER shared_cart_guard BEFORE INSERT OR UPDATE ON enab.cart FOR EACH ROW EXECUTE FUNCTION enab.guard_shared_cart();

-- Replace one-order-per-shared-cart with one-order-per-shop and guarded one-checkout-per-cart.
DROP INDEX enab.shared_order_once;
CREATE UNIQUE INDEX shared_order_once ON enab.sales_order(cart_id,shop_id) WHERE source='shared';
CREATE FUNCTION enab.guard_shared_order() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $fn$
DECLARE actor uuid:=api_actor();basket cart;quote jsonb;
BEGIN
 IF NEW.source<>'shared' THEN RETURN NEW;END IF;
 SELECT * INTO basket FROM cart WHERE id=NEW.cart_id FOR UPDATE;
 IF basket.id IS NULL OR basket.kind<>'shared' OR basket.owner_id IS DISTINCT FROM actor OR NEW.buyer_id IS DISTINCT FROM actor
  OR basket.status<>'review' OR basket.approved_revision IS DISTINCT FROM basket.revision
  OR basket.submitted_revision IS DISTINCT FROM basket.revision OR NEW.cart_revision IS DISTINCT FROM basket.revision
  OR NOT has_permission(actor,'order.place',actor)
  OR NOT EXISTS(SELECT FROM cart_invite i JOIN account a ON a.id=i.helper_id AND a.status='active'
    WHERE i.cart_id=basket.id AND i.accepted_at IS NOT NULL AND i.revoked_at IS NULL AND i.expires_at>clock_timestamp())
 THEN RAISE EXCEPTION 'Only owner orders current approved active shared cart';END IF;
 SELECT snapshot INTO quote FROM checkout_quote q WHERE q.id=NEW.checkout_quote_id AND q.buyer_id=actor AND q.expires_at>clock_timestamp()
  AND q.snapshot->>'source'='shared' AND q.snapshot->>'cartId'=basket.id::text AND (q.snapshot->>'revision')::integer=basket.revision;
 IF quote IS NULL OR NEW.recipient IS DISTINCT FROM quote->'input'->'recipient'
  OR NEW.method IS DISTINCT FROM quote->'input'->>'method' OR NEW.delivery IS DISTINCT FROM quote->'input'->>'delivery'
  OR NEW.invoice IS DISTINCT FROM quote->'input'->'invoice'
  OR NOT EXISTS(SELECT FROM jsonb_array_elements(quote->'groups') g WHERE g->>'shopId'=NEW.shop_id::text
    AND (g->>'subtotal')::bigint=NEW.subtotal AND (g->>'shipping')::bigint=NEW.shipping
    AND (g->>'discount')::bigint=NEW.discount AND (g->>'extraFees')::bigint=NEW.extra_fees)
  OR EXISTS(SELECT FROM sales_order WHERE cart_id=basket.id AND checkout_quote_id IS DISTINCT FROM NEW.checkout_quote_id)
 THEN RAISE EXCEPTION 'Shared orders must belong to one trusted current checkout';END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER shared_order_guard BEFORE INSERT ON enab.sales_order FOR EACH ROW EXECUTE FUNCTION enab.guard_shared_order();

REVOKE ALL ON FUNCTION enab.guard_shared_invite(),enab.guard_shared_cart(),enab.guard_shared_order() FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.guard_shared_invite(),enab.guard_shared_cart(),enab.guard_shared_order() TO enab_app;
GRANT INSERT ON enab.cart_invite TO enab_app;
GRANT UPDATE(helper_id,accepted_at,revoked_at,revoked_by,closed_reason) ON enab.cart_invite TO enab_app;
GRANT UPDATE(status,submitted_revision,review_requested_at,approved_revision,approved_at,approved_by,completed_checkout_id,completed_at,completed_by) ON enab.cart TO enab_app;
