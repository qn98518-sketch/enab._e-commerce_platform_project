-- Test double only. Run once in an empty, disposable PostgreSQL database.
CREATE SCHEMA enab;
CREATE TABLE enab.account(id uuid PRIMARY KEY, status text, closed_at timestamptz);
CREATE TABLE enab.account_identity(account_id uuid, issuer text, subject text, disabled_at timestamptz);
CREATE TABLE enab.product(id uuid PRIMARY KEY, shop_id uuid);
CREATE TABLE enab.listing(id uuid PRIMARY KEY, product_id uuid, status text, revision int, title text,
 description text, origin text, attributes jsonb, updated_by uuid, updated_at timestamptz);
CREATE TABLE enab.audit_event(actor_id uuid, entity_id uuid, correlation_id uuid, shop_id uuid,
 action text, entity_type text, result text, created_at timestamptz,
 CHECK(actor_id = current_setting('enab.actor_id')::uuid));
CREATE TABLE enab.conversation(id uuid PRIMARY KEY, buyer_id uuid, shop_id uuid, sku_id uuid);
CREATE TABLE enab.message(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),conversation_id uuid,
 sender_id uuid,client_key text,body text,sent_at timestamptz,UNIQUE(conversation_id,sender_id,client_key));
CREATE TABLE enab.test_permission(actor uuid, permission text, shop uuid);
CREATE TABLE enab.test_grant(actor uuid, listing uuid, can_edit boolean, expires_at timestamptz);
CREATE FUNCTION enab.has_permission(uuid,text,uuid) RETURNS boolean LANGUAGE sql AS $$
 SELECT EXISTS(SELECT FROM enab.test_permission WHERE actor=$1 AND permission=$2 AND shop=$3)
$$;
CREATE FUNCTION enab.can_assist_draft(uuid,uuid,boolean) RETURNS boolean LANGUAGE sql AS $$
 SELECT EXISTS(SELECT FROM enab.test_grant WHERE actor=$1 AND listing=$2 AND (NOT $3 OR can_edit)
 AND expires_at > clock_timestamp())
$$;

CREATE TABLE enab.schema_version(version text, applied_at timestamptz);
INSERT INTO enab.schema_version VALUES ('2.1',now());
CREATE TABLE enab.sku(stock int, held int);

