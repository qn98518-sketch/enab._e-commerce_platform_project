-- Applied once 2026-12-21 after explicit user approval. Active grant expires 2027-01-20 06:37:44 UTC.
-- Do not rerun/renew after expiry without new user approval.
-- Independent financial evidence review; no admin, bank-transfer API or browser DB grants.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $grant$
DECLARE recipient uuid;grantor uuid;
BEGIN
 SELECT id INTO STRICT recipient FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active';
 SELECT id INTO STRICT grantor FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active';
 INSERT INTO enab.permissions(code,scope,label)VALUES('finance.review','system','Đối soát và xét chứng từ tài chính thủ công, không chuyển tiền') ON CONFLICT(code)DO NOTHING;
 INSERT INTO enab.roles(code,scope,label)VALUES('manual_finance_reviewer','system','Đối soát tài chính độc lập') ON CONFLICT(code)DO NOTHING;
 INSERT INTO enab.role_permissions(role_code,permission_code,scope)VALUES('manual_finance_reviewer','finance.review','system')ON CONFLICT DO NOTHING;
 IF EXISTS(SELECT FROM enab.role_permissions WHERE role_code='manual_finance_reviewer' AND permission_code<>'finance.review')THEN RAISE EXCEPTION 'Unexpected role mapping';END IF;
 IF NOT EXISTS(SELECT FROM enab.account_roles WHERE user_id=recipient AND role_code='manual_finance_reviewer' AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp()))THEN
  INSERT INTO enab.account_roles(user_id,role_code,granted_by,expires_at,reason)VALUES(recipient,'manual_finance_reviewer',grantor,clock_timestamp()+interval '30 days','Người dùng phê duyệt vai trò đối soát thủ công giai đoạn1; độc lập với chủ shop/người nộp, chứng từ bắt buộc; không chuyển tiền tự động');
 END IF;
END $grant$;
COMMIT;
