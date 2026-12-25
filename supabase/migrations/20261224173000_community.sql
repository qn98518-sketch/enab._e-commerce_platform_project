-- Community moderation/tag permissions are independent from Marketplace claims.
BEGIN;
CREATE TABLE enab.community_record(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),kind text NOT NULL CHECK(kind IN('post','comment','group','topic','mentor','partner','mentor_request','report','appeal')),
 author_id uuid NOT NULL REFERENCES enab.account,title text NOT NULL,body text NOT NULL,
 parent_id uuid REFERENCES enab.community_record,group_id uuid REFERENCES enab.community_record,topic_id uuid REFERENCES enab.community_record,target_account_id uuid REFERENCES enab.account,
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','published','hidden','approved','rejected','assigned','resolved')),
 revision integer NOT NULL DEFAULT 0,reviewed_by uuid REFERENCES enab.account,assigned_to uuid REFERENCES enab.account,reason text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),updated_at timestamptz NOT NULL DEFAULT clock_timestamp());
CREATE INDEX community_record_feed ON enab.community_record(kind,status,created_at DESC,id);
CREATE TABLE enab.community_membership(
 group_id uuid NOT NULL REFERENCES enab.community_record,account_id uuid NOT NULL REFERENCES enab.account,
 role text NOT NULL DEFAULT 'member' CHECK(role IN('member','moderator')),status text NOT NULL DEFAULT 'active' CHECK(status IN('active','left','suspended')),
 joined_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(group_id,account_id));
CREATE TABLE enab.community_tag(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_id uuid NOT NULL REFERENCES enab.account,
 kind text NOT NULL CHECK(kind IN('pwd','support_center')),application_id uuid REFERENCES enab.application,evidence_ref text NOT NULL,
 consent_version text NOT NULL,consent_until timestamptz NOT NULL,consented_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','approved','needs_info','rejected','revoked')),
 revision integer NOT NULL DEFAULT 0,valid_until timestamptz,reviewed_by uuid REFERENCES enab.account,reason text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(reviewed_by IS NULL OR reviewed_by<>account_id),CHECK(valid_until IS NULL OR valid_until<=consent_until));
CREATE UNIQUE INDEX community_pending_tag ON enab.community_tag(account_id,kind) WHERE status IN('submitted','needs_info','approved');
CREATE TABLE enab.community_sanction(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_id uuid NOT NULL REFERENCES enab.account,
 scope text NOT NULL CHECK(scope IN('post','comment','live','donate','bid')),case_id uuid NOT NULL REFERENCES enab.community_record,
 expires_at timestamptz NOT NULL,reason text NOT NULL,created_by uuid NOT NULL REFERENCES enab.account,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),revoked_by uuid REFERENCES enab.account,revoked_at timestamptz,
 CHECK(created_by<>account_id),CHECK(expires_at>created_at),CHECK((revoked_by IS NULL)=(revoked_at IS NULL)));
ALTER TABLE enab.community_record ADD COLUMN sanction_id uuid REFERENCES enab.community_sanction;
CREATE UNIQUE INDEX community_one_appeal ON enab.community_record(author_id,sanction_id) WHERE kind='appeal' AND status IN('submitted','assigned');
CREATE TABLE enab.community_live(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),host_id uuid NOT NULL REFERENCES enab.account,tag_id uuid NOT NULL REFERENCES enab.community_tag,
 title text NOT NULL,description text NOT NULL,starts_at timestamptz NOT NULL,ends_at timestamptz NOT NULL,
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','approved','live','paused','ended','cancelled','rejected')),
 provider_room_id text,revision integer NOT NULL DEFAULT 0,reviewed_by uuid REFERENCES enab.account,reason text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),CHECK(ends_at>starts_at),CHECK(reviewed_by IS NULL OR reviewed_by<>host_id));
CREATE TABLE enab.community_command(actor_id uuid NOT NULL REFERENCES enab.account,request_key uuid NOT NULL,input jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,request_key));
-- Explicit statements keep security review and Dashboard RLS detection unambiguous.
ALTER TABLE enab.community_record ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_record FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_record TO enab_app;
ALTER TABLE enab.community_membership ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_membership FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_membership TO enab_app;
ALTER TABLE enab.community_tag ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_tag FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_tag TO enab_app;
ALTER TABLE enab.community_sanction ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_sanction FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_sanction TO enab_app;
ALTER TABLE enab.community_live ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_live FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_live TO enab_app;
ALTER TABLE enab.community_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_command FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_command TO enab_app;
CREATE POLICY community_record_read ON enab.community_record FOR SELECT TO enab_app USING(author_id=enab.api_actor() OR (kind IN('post','comment','group','topic','mentor','partner') AND status IN('published','approved')) OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY community_record_insert ON enab.community_record FOR INSERT TO enab_app WITH CHECK(author_id=enab.api_actor() AND status='submitted');
CREATE POLICY community_record_update ON enab.community_record FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.community.manage'));
CREATE POLICY community_membership_read ON enab.community_membership FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY community_membership_insert ON enab.community_membership FOR INSERT TO enab_app WITH CHECK(account_id=enab.api_actor());
CREATE POLICY community_membership_update ON enab.community_membership FOR UPDATE TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.community.manage'));
CREATE POLICY community_tag_read ON enab.community_tag FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY community_tag_insert ON enab.community_tag FOR INSERT TO enab_app WITH CHECK(account_id=enab.api_actor() AND status='submitted');
CREATE POLICY community_tag_update ON enab.community_tag FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.community.manage'));
CREATE POLICY community_sanction_read ON enab.community_sanction FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY community_sanction_write ON enab.community_sanction FOR ALL TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.community.manage')) WITH CHECK(enab.has_permission(enab.api_actor(),'admin.community.manage'));
CREATE POLICY community_live_read ON enab.community_live FOR SELECT TO enab_app USING(host_id=enab.api_actor() OR status IN('approved','live','paused','ended') OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY community_live_insert ON enab.community_live FOR INSERT TO enab_app WITH CHECK(host_id=enab.api_actor() AND status='submitted');
CREATE POLICY community_live_update ON enab.community_live FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.community.manage'));
CREATE POLICY community_command_read ON enab.community_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY community_command_insert ON enab.community_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor());
COMMIT;
