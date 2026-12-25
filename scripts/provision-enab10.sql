-- Run only after the owner approves the exact manager/grantor emails and campaign limits.
-- Supply emails with transaction-local enab.voucher_manager_email/enab.voucher_grantor_email.
-- No default identity, no self-grant, no disabled authorization trigger.
DO $$
DECLARE manager_id uuid; grantor_id uuid; promo_id uuid;
BEGIN
 SELECT id INTO STRICT manager_id FROM enab.account WHERE lower(email)=lower(current_setting('enab.voucher_manager_email')) AND status='active';
 SELECT id INTO STRICT grantor_id FROM enab.account WHERE lower(email)=lower(current_setting('enab.voucher_grantor_email')) AND status='active';
 IF manager_id=grantor_id THEN RAISE EXCEPTION 'Independent grantor required'; END IF;
 INSERT INTO enab.roles(code,scope,label) VALUES('voucher_manager','system','Quản lý voucher nền tảng') ON CONFLICT DO NOTHING;
 IF EXISTS(SELECT FROM enab.roles WHERE code='voucher_manager' AND (scope<>'system' OR NOT enabled)) OR
    EXISTS(SELECT FROM enab.role_permissions WHERE role_code='voucher_manager' AND permission_code<>'voucher.platform') THEN
   RAISE EXCEPTION 'Review existing manager role before provisioning';
 END IF;
 INSERT INTO enab.role_permissions(role_code,permission_code,scope) VALUES('voucher_manager','voucher.platform','system') ON CONFLICT DO NOTHING;
 PERFORM set_config('enab.actor_id',grantor_id::text,true);
 IF NOT enab.has_permission(manager_id,'voucher.platform') THEN
   INSERT INTO enab.account_roles(user_id,role_code,granted_by,reason)
   VALUES(manager_id,'voucher_manager',grantor_id,'Project owner explicitly approved phase-1 voucher management');
 END IF;
 PERFORM set_config('enab.actor_id',manager_id::text,true);
 IF EXISTS(SELECT FROM enab.voucher WHERE code='ENAB10') THEN
   RAISE EXCEPTION 'ENAB10 already exists; inspect instead of overwriting published conditions';
 END IF;
 INSERT INTO enab.voucher(code,title,percent_off,min_spend,max_discount,starts_at,ends_at,enabled,max_uses,per_user_limit,budget_vnd)
 VALUES('ENAB10','Ưu đãi giai đoạn 1 — giảm 10%, tối đa 30.000đ',10,0,30000,clock_timestamp(),clock_timestamp()+interval '30 days',false,100,1,3000000)
 RETURNING id INTO promo_id;
 UPDATE enab.voucher SET enabled=true WHERE id=promo_id;
END $$;
