-- Dependencies invoked by the existing cart guard and order-status reader.
-- Private runtime only; no grant to anon/authenticated, no business permission escalation.
BEGIN;
GRANT EXECUTE ON FUNCTION enab.can_assist_cart(uuid,uuid) TO enab_app;
GRANT SELECT ON enab.cart_invite,enab.payment TO enab_app;
COMMIT;
