-- PROPOSED ONLY. Requires explicit approval before COMMIT on Production.
-- Two existing verified accounts; five domain roles for seven days. No system.grant/account.manage/payment rights.
BEGIN;
SET LOCAL lock_timeout='3s';
DO $uat_roles$
DECLARE author uuid;reviewer uuid;recipient uuid;issuer uuid;domain text;role_name text;
BEGIN
 SELECT id INTO STRICT author FROM enab.account WHERE lower(email)='qn98518@gmail.com' AND status='active' AND closed_at IS NULL AND email_verified_at IS NOT NULL;
 SELECT id INTO STRICT reviewer FROM enab.account WHERE lower(email)='quannmth03121@fpt.edu.vn' AND status='active' AND closed_at IS NULL AND email_verified_at IS NOT NULL;
 IF author=reviewer THEN RAISE EXCEPTION 'Two independent accounts required';END IF;
 FOREACH recipient IN ARRAY ARRAY[author,reviewer] LOOP
  issuer:=CASE WHEN recipient=author THEN reviewer ELSE author END;
  FOREACH domain IN ARRAY ARRAY['catalog','cms','academy','community','b2b'] LOOP
   role_name:='admin_'||domain||'_operator';
   IF NOT EXISTS(SELECT FROM enab.roles WHERE code=role_name AND scope='system' AND enabled) THEN RAISE EXCEPTION 'Missing enabled role %',role_name;END IF;
   IF EXISTS(SELECT FROM enab.role_permissions WHERE role_code=role_name AND permission_code<>ALL(ARRAY['admin.'||domain||'.read','admin.'||domain||'.manage'])) THEN RAISE EXCEPTION 'Unexpected additional permission in %',role_name;END IF;
   IF EXISTS(SELECT FROM enab.account_roles WHERE user_id=recipient AND role_code=role_name AND revoked_at IS NULL AND (expires_at IS NULL OR expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Existing active grant: inspect instead of extending %',role_name;END IF;
   PERFORM set_config('enab.actor_id',issuer::text,true);
   INSERT INTO enab.account_roles(user_id,role_code,granted_by,expires_at,reason)
   VALUES(recipient,role_name,issuer,clock_timestamp()+interval '7 days','UAT Admin theo phê duyệt chủ dự án: quyền theo miền nghiệp vụ trong 7 ngày, reviewer độc lập, không quyền cấp vai trò/quản lý tài khoản/chuyển tiền.');
  END LOOP;
 END LOOP;
END $uat_roles$;
COMMIT;
