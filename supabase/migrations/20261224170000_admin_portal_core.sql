-- Admin Portal V1.3: explicit permissions, no account assignments or demo data.
BEGIN;
INSERT INTO enab.permissions(code,scope,label)
SELECT 'admin.'||g.code||'.'||a.code,'system','Admin: '||g.label||' / '||a.label
FROM (VALUES ('identity','Người dùng'),('catalog','Danh mục'),('b2b','Business B2B'),('orders','Đơn hàng'),('finance','Tài chính'),('cms','Nội dung'),('support','Hỗ trợ'),('academy','Academy'),('community','Community'),('impact','Tác động'),('system','Hệ thống')) AS g(code,label)
CROSS JOIN (VALUES('read','xem'),('manage','quản lý')) AS a(code,label)
ON CONFLICT(code) DO NOTHING;
INSERT INTO enab.permissions(code,scope,label) VALUES('admin.audit.read','system','Đọc nhật ký vận hành') ON CONFLICT(code) DO NOTHING;
INSERT INTO enab.roles(code,scope,label)
SELECT 'admin_'||code||'_operator','system',label FROM (VALUES('identity','Quản lý người dùng'),('catalog','Quản lý danh mục'),('b2b','Điều phối B2B'),('orders','Vận hành đơn'),('finance','Vận hành tài chính'),('cms','Quản lý nội dung'),('support','Quản lý hỗ trợ'),('academy','Quản lý Academy'),('community','Quản lý Community'),('impact','Báo cáo tác động'),('system','Giám sát hệ thống')) AS g(code,label)
ON CONFLICT(code) DO NOTHING;
INSERT INTO enab.role_permissions(role_code,permission_code,scope)
SELECT 'admin_'||g.code||'_operator','admin.'||g.code||'.'||a.code,'system'
FROM (VALUES('identity'),('catalog'),('b2b'),('orders'),('finance'),('cms'),('support'),('academy'),('community'),('impact'),('system')) AS g(code)
CROSS JOIN (VALUES('read'),('manage')) AS a(code) ON CONFLICT DO NOTHING;
-- These roles deliberately do NOT inherit system.grant, account.manage or existing review permissions.
CREATE TABLE enab.admin_command (
 actor_id uuid NOT NULL REFERENCES enab.account,
 request_key uuid NOT NULL,
 input jsonb NOT NULL CHECK(jsonb_typeof(input)='object'),
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,request_key)
);
ALTER TABLE enab.admin_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.admin_command FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.admin_command TO enab_app;
CREATE POLICY admin_command_read ON enab.admin_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY admin_command_insert ON enab.admin_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor() AND (enab.has_permission(enab.api_actor(),'account.manage') OR enab.has_permission(enab.api_actor(),'system.grant') OR enab.has_permission(enab.api_actor(),'admin.catalog.manage')));
-- The runtime already reads these business tables. Additional projections never include addresses,
-- credentials, authentication tokens, bank destinations or evidence bodies.
GRANT SELECT ON enab.roles,enab.permissions,enab.role_permissions,enab.account_roles TO enab_app;
GRANT UPDATE(status,updated_at) ON enab.account TO enab_app;
GRANT INSERT(user_id,role_code,granted_by,expires_at,reason),UPDATE(revoked_at,revoked_by,revoke_reason) ON enab.account_roles TO enab_app;
-- Defense in depth for the trusted runtime: direct writes still require the server-bound actor.
CREATE FUNCTION enab.guard_admin_runtime_writes() RETURNS trigger
LANGUAGE plpgsql SET search_path=pg_catalog,enab AS $$
DECLARE actor uuid:=enab.api_actor();
BEGIN
 IF current_user<>'enab_app' THEN RETURN NEW; END IF;
 IF TG_TABLE_NAME='account' THEN
  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  IF actor IS NULL OR NOT enab.has_permission(actor,'account.manage') OR NEW.id=actor OR OLD.status='closed' OR OLD.closed_at IS NOT NULL OR NEW.status NOT IN('active','locked') THEN RAISE EXCEPTION 'Account operation forbidden' USING ERRCODE='42501';END IF;
  IF EXISTS(SELECT FROM enab.account_roles ar JOIN enab.role_permissions rp ON rp.role_code=ar.role_code WHERE ar.user_id=NEW.id AND rp.permission_code='system.grant' AND ar.revoked_at IS NULL AND (ar.expires_at IS NULL OR ar.expires_at>clock_timestamp())) THEN RAISE EXCEPTION 'Protected operator' USING ERRCODE='42501';END IF;
 ELSE
  IF actor IS NULL OR NOT enab.has_permission(actor,'system.grant') OR NEW.user_id=actor THEN RAISE EXCEPTION 'Role operation forbidden' USING ERRCODE='42501';END IF;
  IF TG_OP='INSERT' AND (NEW.granted_by<>actor OR NEW.revoked_at IS NOT NULL) THEN RAISE EXCEPTION 'Wrong grant actor' USING ERRCODE='42501';END IF;
  IF TG_OP='UPDATE' AND (NEW.revoked_by IS DISTINCT FROM actor OR NEW.revoked_at IS NULL OR NEW.granted_by IS DISTINCT FROM OLD.granted_by OR NEW.granted_at IS DISTINCT FROM OLD.granted_at OR NEW.expires_at IS DISTINCT FROM OLD.expires_at OR NEW.reason IS DISTINCT FROM OLD.reason) THEN RAISE EXCEPTION 'Only scoped revocation allowed' USING ERRCODE='42501';END IF;
 END IF;
 RETURN NEW;
END$$;
REVOKE ALL ON FUNCTION enab.guard_admin_runtime_writes() FROM PUBLIC,anon,authenticated;
CREATE TRIGGER admin_account_state_guard BEFORE UPDATE OF status ON enab.account FOR EACH ROW EXECUTE FUNCTION enab.guard_admin_runtime_writes();
CREATE TRIGGER admin_role_runtime_guard BEFORE INSERT OR UPDATE ON enab.account_roles FOR EACH ROW EXECUTE FUNCTION enab.guard_admin_runtime_writes();
-- Existing role-history trigger remains authoritative; role rows are revoked, never deleted.
COMMIT;
