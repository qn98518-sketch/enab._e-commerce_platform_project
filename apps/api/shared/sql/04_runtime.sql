-- Local API extensions outside the team namespace. No new columns on shared tables.
CREATE SCHEMA cuog;
REVOKE ALL ON SCHEMA cuog FROM PUBLIC;
CREATE TABLE cuog.invite_secret(grant_id uuid PRIMARY KEY REFERENCES enab.draft_grant, digest text UNIQUE, days integer NOT NULL CHECK(days>0));
CREATE TABLE cuog.ticket_context(ticket_id uuid PRIMARY KEY REFERENCES enab.ticket,shop_id uuid REFERENCES enab.shop,line_id uuid REFERENCES enab.ledger_entry);
CREATE TABLE cuog.message_receipt(message_id uuid REFERENCES enab.message,account_id uuid REFERENCES enab.account,read_at timestamptz DEFAULT now(), PRIMARY KEY(message_id,account_id));
CREATE TABLE cuog.quick_reply(id uuid PRIMARY KEY,shop_id uuid NOT NULL REFERENCES enab.shop,title text NOT NULL,body text NOT NULL);
CREATE TABLE cuog.evidence(id uuid PRIMARY KEY,case_id uuid REFERENCES enab.return_case,account_id uuid REFERENCES enab.account,note text NOT NULL);
CREATE TABLE cuog.revision(entity_id uuid PRIMARY KEY,revision int NOT NULL DEFAULT 1);
CREATE TABLE cuog.package(id uuid PRIMARY KEY REFERENCES enab.shipment, request_key uuid NOT NULL,received_by text, UNIQUE(request_key));
GRANT USAGE ON SCHEMA enab,cuog TO enab_app;
GRANT SELECT,INSERT ON ALL TABLES IN SCHEMA cuog TO enab_app;
GRANT UPDATE(digest) ON cuog.invite_secret TO enab_app;
GRANT UPDATE(revision) ON cuog.revision TO enab_app;
GRANT UPDATE(received_by) ON cuog.package TO enab_app;
GRANT EXECUTE ON FUNCTION enab.has_permission(uuid,text,uuid),enab.actor(),enab.can_assist_draft(uuid,uuid,boolean),enab.accept_draft_invite(uuid,uuid),enab.place_order(text,jsonb,timestamptz),enab.order_transition(uuid,text,text) TO enab_app;
GRANT SELECT ON enab.roles,enab.permissions,enab.role_permissions,enab.account_roles,enab.shop_role,enab.shop,enab.category,enab.catalog,enab.schema_version,enab.settlement_total,enab.payout_account,enab.payment,enab.audit_event TO enab_app;
GRANT SELECT(id,email,email_verified_at,status,preferences,display_name) ON enab.account TO enab_app;
GRANT UPDATE(preferences) ON enab.account TO enab_app;
GRANT SELECT,INSERT ON enab.product,enab.listing,enab.draft_grant,enab.ticket,enab.ticket_reply,enab.sales_order,enab.order_item,enab.reservation,enab.order_event,enab.shipment,enab.shipment_item,enab.shipment_event,enab.inventory_event,enab.external_event,enab.return_case,enab.refund,enab.message,enab.conversation,enab.notification,enab.ledger_entry,enab.payout,enab.settlement,enab.expense,enab.voucher,enab.voucher_sku,enab.voucher_use,enab.review TO enab_app;
GRANT SELECT ON enab.sku,enab.cart,enab.cart_item,enab.cart_invite TO enab_app;
GRANT INSERT ON enab.audit_event,enab.outbox TO enab_app;
GRANT USAGE ON ALL SEQUENCES IN SCHEMA enab TO enab_app;
GRANT UPDATE(stock,held) ON enab.sku TO enab_app;
GRANT UPDATE(revision,status) ON enab.cart TO enab_app;
GRANT DELETE ON enab.cart_item,enab.voucher_sku TO enab_app;
GRANT UPDATE(selected) ON enab.cart_item TO enab_app;
GRANT UPDATE(revoked_at,closed_reason) ON enab.cart_invite TO enab_app;
GRANT UPDATE(status,cancel_reason,cancelled_at,completed_at) ON enab.sales_order TO enab_app;
GRANT UPDATE(status) ON enab.reservation,enab.voucher_use TO enab_app;
GRANT UPDATE(status,pickup_at,handover_ref,handed_over_at,delivered_at,failure_reason) ON enab.shipment TO enab_app;
GRANT UPDATE(status,accepted_at,revoked_at,revoked_by,closed_reason,helper_id,expires_at) ON enab.draft_grant TO enab_app;
GRANT UPDATE(status,title,description,attributes,revision,updated_by) ON enab.listing TO enab_app;
GRANT UPDATE(status,resolution,resolved_at) ON enab.ticket TO enab_app;
GRANT UPDATE(status,reply,decision_by,decision_at,decision_reason,received_at) ON enab.return_case TO enab_app;
GRANT UPDATE(status,settled_at) ON enab.refund TO enab_app;
GRANT UPDATE(read_at) ON enab.notification TO enab_app;
GRANT UPDATE(status,approved_by,approved_at,closed_at) ON enab.settlement TO enab_app;
GRANT UPDATE(status,paid_at,failure_code) ON enab.payout TO enab_app;
GRANT UPDATE(amount,note,incurred_on) ON enab.expense TO enab_app;
GRANT UPDATE(title,starts_at,ends_at,percent_off,budget_vnd,max_discount,enabled,published_at) ON enab.voucher TO enab_app;
GRANT UPDATE(seller_reply,reply_by,replied_at) ON enab.review TO enab_app;


-- Only the trigger bodies can lock the immutable payment and item records.
ALTER FUNCTION enab.guard_quantity() SECURITY DEFINER;
ALTER FUNCTION enab.guard_refund() SECURITY DEFINER;
