-- APPLIED ONCE after explicit approval on2026-12-20. Do not rerun/extend silently.
-- Reviewer grant expires2027-01-19T02:53:05.911412Z.
BEGIN;
SET LOCAL lock_timeout='5s';
DO $grant$ DECLARE issuer uuid;reviewer uuid;BEGIN
 SELECT id INTO STRICT issuer FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active';
 SELECT id INTO STRICT reviewer FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active';
 IF issuer=reviewer OR NOT EXISTS(SELECT FROM enab.roles WHERE code='manual_fulfilment_reviewer' AND enabled) THEN RAISE EXCEPTION 'Invalid distinct accounts or missing approved migration';END IF;
 IF EXISTS(SELECT FROM enab.account_roles WHERE user_id=reviewer AND role_code='manual_fulfilment_reviewer' AND revoked_at IS NULL) THEN RAISE EXCEPTION 'Existing grant: inspect instead of silently extending';END IF;
 PERFORM set_config('enab.actor_id',issuer::text,true);
 INSERT INTO enab.account_roles(user_id,role_code,granted_by,expires_at,reason)
 VALUES(reviewer,'manual_fulfilment_reviewer',issuer,clock_timestamp()+interval '30 days','Chủ dự án phê duyệt quyền đối soát thủ công giao hàng/COD độc lập, có chứng từ; không cấp admin hoặc xử lý shop.');
END $grant$;
COMMIT;
