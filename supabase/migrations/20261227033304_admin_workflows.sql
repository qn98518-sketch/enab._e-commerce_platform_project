-- Additive only. No account assignments, provider keys, monetary entries or demo seed.
BEGIN;
CREATE TABLE enab.admin_case(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 screen text NOT NULL, domain text NOT NULL,
 title text NOT NULL CHECK(length(title) BETWEEN 3 AND 160),
 status text NOT NULL, revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),
 created_by uuid NOT NULL REFERENCES enab.account, subject_id uuid REFERENCES enab.account,
 assigned_to uuid REFERENCES enab.account, reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(), updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK ((screen,domain) IN (('violations','catalog'),
 ('carriers','orders'),
 ('fees','finance'),
 ('physical','support'),
 ('support-teams','support'),
 ('course-categories','academy'),
 ('impact-report','impact'),
 ('ops-report','impact'),
 ('notifications','system'),
 ('integrations','system'),
 ('privacy','system'),
 ('backup','system'),
 ('security','system'),
 ('ai-photo','catalog'),
 ('b2b-invitations','b2b'),
 ('b2b-commitments','b2b'),
 ('guidance','support'),
 ('beneficiaries','impact'),
 ('b2b-review-cases','b2b')))
);
CREATE INDEX admin_case_queue ON enab.admin_case(screen,status,updated_at DESC);
CREATE INDEX admin_case_subject ON enab.admin_case(subject_id,updated_at DESC);
CREATE INDEX admin_case_author ON enab.admin_case(created_by,updated_at DESC);
CREATE UNIQUE INDEX admin_case_invite ON enab.admin_case((data->>'shopId')) WHERE screen='b2b-invitations' AND status='sent';
CREATE UNIQUE INDEX admin_case_commitment ON enab.admin_case((data->>'assessmentId')) WHERE screen='b2b-commitments' AND status IN ('submitted','approved','needs_info');
CREATE UNIQUE INDEX admin_case_review ON enab.admin_case((data->>'grantId')) WHERE screen='b2b-review-cases' AND status IN ('submitted','assigned');
CREATE UNIQUE INDEX admin_case_category ON enab.admin_case(lower(title)) WHERE screen='course-categories';
CREATE UNIQUE INDEX admin_case_impact ON enab.admin_case((data->>'claimId')) WHERE screen='beneficiaries' AND status IN ('submitted','approved','needs_info');
ALTER TABLE enab.admin_case ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.admin_case FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE(status,revision,data,assigned_to,reason,updated_at) ON enab.admin_case TO enab_app;
CREATE POLICY cases_read ON enab.admin_case FOR SELECT TO enab_app USING(
 subject_id=enab.api_actor() OR created_by=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.'||domain||'.read')
 OR (screen='guidance' AND status='published') OR (screen='carriers' AND status='active'));
CREATE POLICY cases_insert ON enab.admin_case FOR INSERT TO enab_app WITH CHECK(
 created_by=enab.api_actor() AND revision=0 AND
 ((subject_id=enab.api_actor() AND status='submitted' AND screen IN ('physical','privacy','violations','b2b-commitments','b2b-review-cases','beneficiaries'))
 OR enab.has_permission(enab.api_actor(),'admin.'||domain||'.manage')));
CREATE POLICY cases_update ON enab.admin_case FOR UPDATE TO enab_app USING(
 enab.has_permission(enab.api_actor(),'admin.'||domain||'.manage') OR
 (subject_id=enab.api_actor() AND screen IN ('physical','b2b-invitations','b2b-commitments','beneficiaries')))
 WITH CHECK(enab.has_permission(enab.api_actor(),'admin.'||domain||'.manage') OR
 (subject_id=enab.api_actor() AND (
 (screen='physical' AND status IN('cancelled','confirmed')) OR
 (screen='b2b-invitations' AND status IN('accepted','declined')) OR
 (screen IN('beneficiaries','b2b-commitments') AND status IN('withdrawn','submitted')))));
CREATE TABLE enab.admin_workflow_command(
 actor_id uuid NOT NULL REFERENCES enab.account, request_key uuid NOT NULL, input jsonb NOT NULL,
 result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,request_key));
ALTER TABLE enab.admin_workflow_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.admin_workflow_command FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.admin_workflow_command TO enab_app;
CREATE POLICY workflow_lookup ON enab.admin_workflow_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY workflow_create ON enab.admin_workflow_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor());
CREATE TABLE enab.admin_visit(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),account_id uuid NOT NULL REFERENCES enab.account,
 session_id uuid NOT NULL UNIQUE, started_at timestamptz NOT NULL DEFAULT now(), seen_at timestamptz NOT NULL DEFAULT now(),
 expires_at timestamptz NOT NULL, revoked_by uuid REFERENCES enab.account, revoked_at timestamptz, revision int NOT NULL DEFAULT 0,
 CHECK ((revoked_at IS NULL)=(revoked_by IS NULL)));
ALTER TABLE enab.admin_visit ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.admin_visit FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE(seen_at,revoked_by,revoked_at,revision) ON enab.admin_visit TO enab_app;
CREATE POLICY visits_read ON enab.admin_visit FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.system.read') OR session_id::text=current_setting('enab.visit_check',true));
-- Run the RLS lookup after setting its scope, regardless of join order.
CREATE FUNCTION enab.admin_session_revoked(sid uuid) RETURNS boolean
LANGUAGE plpgsql SECURITY INVOKER SET search_path = pg_catalog AS $$
DECLARE previous_scope text := current_setting('enab.visit_check',true);
        denied boolean;
BEGIN
 PERFORM set_config('enab.visit_check',sid::text,true);
 SELECT EXISTS (SELECT FROM enab.admin_visit v WHERE v.session_id=sid AND v.revoked_at IS NOT NULL) INTO denied;
 PERFORM set_config('enab.visit_check',coalesce(previous_scope,''),true);
 RETURN denied;
END;
$$;
REVOKE ALL ON FUNCTION enab.admin_session_revoked(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.admin_session_revoked(uuid) TO enab_app;
CREATE POLICY visits_insert ON enab.admin_visit FOR INSERT TO enab_app WITH CHECK(account_id=enab.api_actor() AND revoked_at IS NULL);
CREATE POLICY visits_change ON enab.admin_visit FOR UPDATE TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.system.manage')) WITH CHECK(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.system.manage'));
CREATE TABLE enab.community_restriction(
 account_id uuid PRIMARY KEY REFERENCES enab.account,blocked boolean NOT NULL,
 revision integer NOT NULL DEFAULT 1,reason text NOT NULL,updated_by uuid NOT NULL REFERENCES enab.account,
 updated_at timestamptz NOT NULL DEFAULT now(),CHECK(account_id<>updated_by));
ALTER TABLE enab.community_restriction ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.community_restriction FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.community_restriction TO enab_app;
CREATE POLICY restrictions_read ON enab.community_restriction FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.community.read'));
CREATE POLICY restrictions_write ON enab.community_restriction FOR ALL TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.community.manage')) WITH CHECK(updated_by=enab.api_actor() AND enab.has_permission(enab.api_actor(),'admin.community.manage'));
-- Workflow callback log deliberately excludes hashes, payloads and destinations.
GRANT SELECT(provider,event_key,event_type,correlation_id,received_at,processed_at,last_error_code,attempts) ON enab.external_event TO enab_app;
CREATE TABLE enab.b2b_pause(
 grant_id uuid PRIMARY KEY REFERENCES enab.b2b_grant,
 requested_by uuid NOT NULL REFERENCES enab.account, created_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE enab.b2b_pause ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.b2b_pause FROM PUBLIC,anon,authenticated;
GRANT SELECT(grant_id),INSERT,DELETE ON enab.b2b_pause TO enab_app;
CREATE POLICY pause_read ON enab.b2b_pause FOR SELECT TO enab_app USING(enab.api_actor() IS NOT NULL);
CREATE POLICY pause_request ON enab.b2b_pause FOR INSERT TO enab_app WITH CHECK(requested_by=enab.api_actor() AND EXISTS(SELECT FROM enab.b2b_grant g JOIN enab.shop s ON s.id=g.shop_id WHERE g.id=grant_id AND s.owner_id=enab.api_actor()));
CREATE POLICY pause_clear ON enab.b2b_pause FOR DELETE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.b2b.manage'));
CREATE TABLE enab.admin_trial(
 actor_id uuid PRIMARY KEY REFERENCES enab.account, state jsonb NOT NULL,revision integer NOT NULL DEFAULT 0,
 updated_at timestamptz NOT NULL DEFAULT now());
ALTER TABLE enab.admin_trial ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.admin_trial FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE(state,revision,updated_at) ON enab.admin_trial TO enab_app;
CREATE POLICY trial_own ON enab.admin_trial FOR ALL TO enab_app USING(actor_id=enab.api_actor()) WITH CHECK(actor_id=enab.api_actor());
COMMIT;
