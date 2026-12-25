BEGIN;
CREATE TABLE IF NOT EXISTS enab.verification_evidence (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 owner_id uuid NOT NULL REFERENCES enab.account,
 purpose text NOT NULL CHECK(purpose IN ('claim','report')),
 file_name text NOT NULL,
 mime_type text NOT NULL CHECK(mime_type IN ('image/jpeg','image/png','application/pdf')),
 body bytea NOT NULL CHECK(octet_length(body) BETWEEN 1 AND 2097152),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX IF NOT EXISTS verification_evidence_owner ON enab.verification_evidence(owner_id,created_at);
REVOKE ALL ON enab.verification_evidence FROM PUBLIC;
ALTER TABLE enab.claim ADD COLUMN IF NOT EXISTS public_summary text NOT NULL DEFAULT '' CHECK(length(public_summary)<=2000);
ALTER TABLE enab.claim ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT clock_timestamp();
ALTER TABLE enab.ticket ADD COLUMN IF NOT EXISTS target_type text CHECK(target_type IN ('shop','sku','claim'));
ALTER TABLE enab.ticket ADD COLUMN IF NOT EXISTS target_id uuid;
CREATE INDEX IF NOT EXISTS claim_request_owner ON enab.claim(submitted_by,created_at);
CREATE UNIQUE INDEX IF NOT EXISTS claim_one_pending_scope ON enab.claim(shop_id,kind,coalesce(sku_id,'00000000-0000-0000-0000-000000000000'::uuid)) WHERE status IN ('submitted','needs_info','appealed');
CREATE OR REPLACE FUNCTION enab.guard_claim_public_summary() RETURNS trigger LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
BEGIN
 IF OLD.status='approved' AND NEW.status='approved' AND NEW.public_summary IS DISTINCT FROM OLD.public_summary THEN
  RAISE EXCEPTION 'Gửi hồ sơ mới khi thay nội dung đã duyệt';
 END IF;
 RETURN NEW;
END $$;
DO $$ BEGIN IF NOT EXISTS(SELECT FROM pg_trigger WHERE tgrelid='enab.claim'::regclass AND tgname='claim_public_summary_guard') THEN CREATE TRIGGER claim_public_summary_guard BEFORE UPDATE ON enab.claim FOR EACH ROW EXECUTE FUNCTION enab.guard_claim_public_summary(); END IF; END $$;
REVOKE ALL ON FUNCTION enab.guard_claim_public_summary() FROM PUBLIC;
CREATE OR REPLACE VIEW enab.visible_claim AS
SELECT c.id,c.shop_id,c.sku_id,c.kind FROM enab.claim c JOIN enab.shop s ON s.id=c.shop_id
JOIN enab.application a ON a.id=s.application_id AND a.applicant_id=s.owner_id
JOIN enab.account u ON u.id=a.applicant_id
WHERE c.status='approved' AND s.status='active' AND a.status='approved' AND u.status='active'
 AND (a.subject_type<>'representative' OR (a.authority_until>=current_date AND btrim(coalesce(a.authority_basis,''))<>''))
 AND (c.kind<>'inclusive' OR (a.subject_type IN ('organization','representative') AND btrim(coalesce(a.organization_name,''))<>'' AND btrim(coalesce(a.registration_ref,''))<>''))
 AND c.consent_at<=statement_timestamp() AND c.consent_version IS NOT NULL AND c.consent_by IS NOT NULL AND c.withdrawn_at IS NULL
 AND btrim(c.public_summary)<>'' AND c.valid_from<=statement_timestamp() AND c.valid_until>statement_timestamp();
REVOKE ALL ON enab.visible_claim FROM PUBLIC;
DO $$ DECLARE browser_role text; BEGIN
 FOREACH browser_role IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS(SELECT FROM pg_roles WHERE rolname=browser_role) THEN
   EXECUTE format('REVOKE ALL ON enab.verification_evidence,enab.visible_claim FROM %I',browser_role);
   EXECUTE format('REVOKE ALL ON FUNCTION enab.guard_claim_public_summary() FROM %I',browser_role);
  END IF;
 END LOOP;
END $$;
GRANT SELECT ON enab.visible_claim,enab.claim,enab.ticket,enab.verification_evidence,enab.application,enab.shop,enab.sku,enab.product,enab.listing,enab.roles,enab.permissions,enab.role_permissions,enab.account_roles,enab.shop_role TO enab_app;
GRANT INSERT ON enab.verification_evidence,enab.claim,enab.ticket TO enab_app;
GRANT UPDATE(status,reviewed_by,reviewed_at,decision_reason,valid_from,valid_until,public_summary,consent_at,consent_version,consent_by,withdrawn_at,updated_at) ON enab.claim TO enab_app;
GRANT UPDATE(status,resolution,resolved_at,updated_at,assigned_to) ON enab.ticket TO enab_app;
GRANT EXECUTE ON FUNCTION enab.has_permission(uuid,text,uuid),enab.api_actor() TO enab_app;
INSERT INTO enab.content(kind,slug,version,title,body,published_at) VALUES
('policy','verification-publication-consent',1,'Công khai nhãn và phạm vi xác minh','Tôi đồng ý công khai tên gian hàng, loại nhãn, SKU nếu có, thời hạn và mô tả hoạt động sau khi được xét duyệt. Bằng chứng, giấy tờ và danh tính người báo cáo được giữ riêng. Tôi có thể rút đồng thuận để dừng công khai nhãn.',now())
ON CONFLICT(kind,slug,version) DO NOTHING;
COMMIT;
