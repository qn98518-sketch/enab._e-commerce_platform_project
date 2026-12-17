BEGIN;
-- Separate dispatch from sensitive review. No existing account is given a new role.
ALTER TABLE enab.claim ADD COLUMN IF NOT EXISTS assigned_to uuid REFERENCES enab.account;
CREATE INDEX IF NOT EXISTS claim_assigned_queue ON enab.claim(assigned_to,created_at)
 WHERE status IN ('submitted','needs_info','appealed','approved');
INSERT INTO enab.permissions(code,scope,label) VALUES ('claim.assign','system','Phân công hồ sơ xác minh')
 ON CONFLICT(code) DO NOTHING;
INSERT INTO enab.role_permissions(role_code,permission_code,scope) VALUES ('admin','claim.assign','system')
 ON CONFLICT(role_code,permission_code) DO NOTHING;
GRANT UPDATE(assigned_to) ON enab.claim TO enab_app;
COMMIT;
