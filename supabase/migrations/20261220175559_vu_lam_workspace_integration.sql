-- Selective vu-lam integration, real enab schema; no demo/local tables, identities or seed policies.
ALTER TABLE enab.application ADD COLUMN details jsonb NOT NULL DEFAULT '{}',ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0),ADD COLUMN priority_status text CHECK(priority_status IN('pending','approved','rejected')),ADD COLUMN priority_reason text,ADD COLUMN request_key uuid;
CREATE UNIQUE INDEX workspace_application_request ON enab.application(applicant_id,request_key) WHERE request_key IS NOT NULL;
ALTER TABLE enab.product ADD COLUMN workspace_revision integer NOT NULL DEFAULT 1 CHECK(workspace_revision>0);
ALTER TABLE enab.listing ADD COLUMN draft_data jsonb NOT NULL DEFAULT '{}',ADD COLUMN category_snapshot jsonb;
ALTER TABLE enab.category ADD COLUMN rules jsonb NOT NULL DEFAULT '{"revision":1,"origin_evidence_required":false,"attributes":[]}';
ALTER TABLE enab.shop ADD COLUMN workspace_revision integer NOT NULL DEFAULT 1 CHECK(workspace_revision>0),ADD COLUMN draft_profile jsonb,ADD COLUMN pending_profile jsonb,ADD COLUMN pending_revision integer,ADD COLUMN profile_reason text,ADD COLUMN pending_status text CHECK(pending_status IN('submitted','approved','rejected'));
ALTER TABLE enab.payout_account ADD COLUMN created_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE enab.ticket ADD COLUMN workspace_managed boolean NOT NULL DEFAULT false,ADD COLUMN workspace_context jsonb,ADD COLUMN revision integer NOT NULL DEFAULT 1 CHECK(revision>0),ADD COLUMN request_key uuid,ADD COLUMN request_hash text;
CREATE UNIQUE INDEX workspace_ticket_request ON enab.ticket(requester_id,request_key) WHERE request_key IS NOT NULL;
ALTER TABLE enab.ticket_reply ADD COLUMN request_key uuid;
CREATE UNIQUE INDEX workspace_reply_request ON enab.ticket_reply(ticket_id,author_id,request_key) WHERE request_key IS NOT NULL;
ALTER TABLE enab.content ADD COLUMN workspace_status text NOT NULL DEFAULT 'draft' CHECK(workspace_status IN('draft','approved')),ADD COLUMN workspace_sample boolean NOT NULL DEFAULT false,ADD COLUMN owner_label text,ADD COLUMN effective_at timestamptz NOT NULL DEFAULT clock_timestamp(),ADD COLUMN updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),ADD COLUMN created_by uuid REFERENCES enab.account(id),ADD COLUMN reviewed_by uuid REFERENCES enab.account(id),ADD COLUMN help_kind text CHECK(help_kind IN('faq','guide')),ADD COLUMN help_category text,ADD COLUMN links jsonb NOT NULL DEFAULT '[]';
UPDATE enab.content SET workspace_status='approved',effective_at=published_at WHERE published_at IS NOT NULL;
CREATE FUNCTION enab.freeze_workspace_content() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF OLD.workspace_status='approved' AND (NEW.kind,NEW.slug,NEW.version,NEW.title,NEW.body,NEW.owner_label,NEW.published_at,NEW.effective_at,NEW.links) IS DISTINCT FROM (OLD.kind,OLD.slug,OLD.version,OLD.title,OLD.body,OLD.owner_label,OLD.published_at,OLD.effective_at,OLD.links) THEN RAISE EXCEPTION 'Tạo phiên bản mới để đổi nội dung đã công bố';END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER workspace_content_immutable BEFORE UPDATE ON enab.content FOR EACH ROW EXECUTE FUNCTION enab.freeze_workspace_content();
REVOKE ALL ON FUNCTION enab.freeze_workspace_content() FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.sales_order ADD COLUMN policy_snapshot jsonb NOT NULL DEFAULT '[]';
CREATE TABLE enab.workspace_file(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),owner_id uuid NOT NULL REFERENCES enab.account(id),
 purpose text NOT NULL CHECK(purpose IN('application','origin','product_image','shop_image','ticket')),target_id uuid NOT NULL,
 binding text,purpose_detail text CHECK(purpose_detail IN('identity','authority','priority')),file_name text NOT NULL CHECK(length(file_name)<=200),
 mime_type text NOT NULL CHECK(mime_type IN('image/webp','application/pdf')),body bytea NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2097152),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),published_at timestamptz,
 CHECK(purpose NOT IN('product_image','shop_image') OR mime_type='image/webp'),
 CHECK(published_at IS NULL OR purpose IN('product_image','shop_image'))
);
CREATE INDEX workspace_file_target ON enab.workspace_file(target_id,purpose,created_at);
ALTER TABLE enab.workspace_file ENABLE ROW LEVEL SECURITY;
CREATE POLICY workspace_file_read ON enab.workspace_file FOR SELECT TO enab_app USING(
 owner_id=enab.api_actor()
 OR (purpose='application' AND enab.has_permission(enab.api_actor(),'application.review') AND EXISTS(SELECT FROM enab.application a WHERE a.id=target_id AND a.applicant_id<>enab.api_actor() AND a.status<>'draft'))
 OR (purpose IN('origin','product_image') AND enab.has_permission(enab.api_actor(),'listing.review') AND EXISTS(SELECT FROM enab.product p JOIN enab.shop s ON s.id=p.shop_id JOIN enab.listing l ON l.product_id=p.id WHERE p.id=target_id AND s.owner_id<>enab.api_actor() AND l.status IN('submitted','approved') AND ((l.draft_data->'originEvidenceIds') ? workspace_file.id::text OR l.draft_data->>'image'='image:'||workspace_file.id::text)))
 OR (purpose='ticket' AND enab.has_permission(enab.api_actor(),'support.manage') AND EXISTS(SELECT FROM enab.ticket t WHERE t.id=target_id AND (t.assigned_to IS NULL OR t.assigned_to=enab.api_actor())))
 OR (purpose='shop_image' AND enab.has_permission(enab.api_actor(),'application.review') AND EXISTS(SELECT FROM enab.shop s WHERE s.id=target_id AND s.owner_id<>enab.api_actor() AND s.pending_status='submitted')));
CREATE POLICY workspace_file_insert ON enab.workspace_file FOR INSERT TO enab_app WITH CHECK(owner_id=enab.api_actor());
CREATE POLICY workspace_file_update ON enab.workspace_file FOR UPDATE TO enab_app USING(owner_id=enab.api_actor() OR (purpose='product_image' AND enab.has_permission(enab.api_actor(),'listing.review')) OR (purpose='shop_image' AND enab.has_permission(enab.api_actor(),'application.review')))
 WITH CHECK(published_at IS NULL OR (purpose='product_image' AND EXISTS(SELECT FROM enab.listing l WHERE l.product_id=target_id AND l.status='approved' AND l.draft_data->>'image'='image:'||workspace_file.id::text)) OR (purpose='shop_image' AND EXISTS(SELECT FROM enab.shop s WHERE s.id=target_id AND (s.logo_key='/api/backend/workspace/media/'||workspace_file.id::text OR s.cover_key='/api/backend/workspace/media/'||workspace_file.id::text))));
REVOKE ALL ON enab.workspace_file FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.workspace_file TO enab_app;
GRANT UPDATE(purpose_detail,published_at) ON enab.workspace_file TO enab_app;
CREATE FUNCTION enab.workspace_public_media(p_id uuid) RETURNS TABLE(body bytea,mime_type text) LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
 SELECT f.body,f.mime_type FROM enab.workspace_file f WHERE f.id=p_id AND f.published_at IS NOT NULL AND f.purpose IN('product_image','shop_image') AND f.mime_type='image/webp'
$$;
REVOKE ALL ON FUNCTION enab.workspace_public_media(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.workspace_public_media(uuid) TO enab_app;
INSERT INTO enab.permissions(code,scope,label) VALUES('support.manage','system','Tiếp nhận và xử lý phiếu hỗ trợ') ON CONFLICT(code) DO NOTHING;
-- No account_roles or role_permissions changes. Staff assignment requires user's explicit choice.
GRANT SELECT,INSERT,UPDATE ON enab.application,enab.shop,enab.product,enab.listing,enab.listing_image,enab.sku,enab.ticket,enab.ticket_reply,enab.content TO enab_app;
GRANT SELECT,INSERT,UPDATE,DELETE ON enab.product_mark,enab.shop_follow,enab.wallet TO enab_app;
GRANT SELECT,INSERT ON enab.payout_account,enab.audit_event,enab.inventory_event,enab.consent TO enab_app;
-- Category rule editing belongs to a different owner; no category-admin write route/grant is imported.
-- Existing independent application/listing review guards and held-stock constraints remain in force.

CREATE FUNCTION enab.freeze_workspace_order_policy() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$ BEGIN IF NEW.policy_snapshot IS DISTINCT FROM OLD.policy_snapshot THEN RAISE EXCEPTION 'Giữ nguyên phiên bản chính sách của đơn đã đặt';END IF;RETURN NEW;END $$;
CREATE TRIGGER workspace_order_policy_immutable BEFORE UPDATE OF policy_snapshot ON enab.sales_order FOR EACH ROW EXECUTE FUNCTION enab.freeze_workspace_order_policy();
REVOKE ALL ON FUNCTION enab.freeze_workspace_order_policy() FROM PUBLIC,anon,authenticated;

ALTER TABLE enab.product ADD COLUMN workspace_request_key uuid,ADD COLUMN workspace_request_hash text;
CREATE UNIQUE INDEX workspace_product_request ON enab.product(shop_id,workspace_request_key) WHERE workspace_request_key IS NOT NULL;
-- Authority expiry is checked by catalog/checkout as well as the editor, not only by the browser.
CREATE OR REPLACE VIEW enab.catalog AS
 SELECT k.id,k.legacy_id,k.shop_id,s.name AS shop_name,k.product_id,l.title,l.description,k.variant,k.price,k.stock-k.held AS available,
 coalesce(k.image_key,i.object_key) AS object_key,CASE WHEN k.image_key IS NOT NULL THEN k.image_alt ELSE i.alt END AS alt,p.category_id,
 EXISTS(SELECT FROM enab.visible_claim c WHERE c.sku_id=k.id AND c.kind='made') AS made
 FROM enab.sku k JOIN enab.product p ON p.id=k.product_id JOIN enab.shop s ON s.id=k.shop_id JOIN enab.listing l ON l.product_id=p.id AND l.status='approved' JOIN enab.listing_image i ON i.listing_id=l.id AND i.position=0
 WHERE s.status='active' AND s.published_at<=now() AND EXISTS(SELECT FROM enab.application a JOIN enab.account u ON u.id=a.applicant_id WHERE a.id=s.application_id AND a.status='approved' AND u.status='active' AND u.closed_at IS NULL AND (a.subject_type='individual' OR (a.authority_until>=current_date AND a.details->>'scope'='sell')))
 AND p.status='live' AND p.published_at<=now() AND k.active AND EXISTS(SELECT FROM enab.category g WHERE g.id=p.category_id AND g.active);
