-- Versioned managed discovery content, separate from legacy help/policy workflow.
BEGIN;
ALTER TABLE enab.content ADD COLUMN cms_channel text CHECK(cms_channel IN('marketplace','business','academy','community')),
 ADD COLUMN cms_data jsonb CHECK(cms_data IS NULL OR jsonb_typeof(cms_data)='object'),
 ADD COLUMN cms_stage text CHECK(cms_stage IN('draft','submitted','needs_info','approved','published','hidden','rejected')),
 ADD COLUMN cms_revision integer NOT NULL DEFAULT 0 CHECK(cms_revision>=0),
 ADD COLUMN cms_data_revision integer NOT NULL DEFAULT 1 CHECK(cms_data_revision>0),
 ADD COLUMN cms_subject_id uuid REFERENCES enab.account,
 ADD COLUMN cms_updated_by uuid REFERENCES enab.account,
 ADD COLUMN cms_submitted_by uuid REFERENCES enab.account;
-- Keep the legacy policy/help lifecycle unchanged; managed records have their own guards.
ALTER TABLE enab.content ADD CONSTRAINT content_cms_shape CHECK(cms_stage IS NULL OR (
 kind IN('banner','story','collection','need') AND cms_channel IS NOT NULL AND cms_data IS NOT NULL
 AND created_by IS NOT NULL AND cms_updated_by IS NOT NULL
 AND cms_data ? 'position' AND jsonb_typeof(cms_data->'position')='number' AND (cms_data->>'position') ~ '^[0-9]{1,5}$'
 AND (cms_data->>'position')::integer BETWEEN 0 AND 10000
 AND (kind<>'story' OR cms_subject_id IS NOT NULL)
 AND (cms_stage<>'submitted' OR cms_submitted_by IS NOT NULL)
 AND (cms_stage NOT IN('approved','published','hidden') OR (reviewed_by IS NOT NULL
   AND reviewed_by IS DISTINCT FROM created_by AND reviewed_by IS DISTINCT FROM cms_updated_by
   AND reviewed_by IS DISTINCT FROM cms_submitted_by AND reviewed_by IS DISTINCT FROM cms_subject_id))
 AND (cms_stage NOT IN('published','hidden') OR published_at IS NOT NULL)
));
CREATE INDEX content_cms_calendar ON enab.content(cms_channel,kind,cms_stage,published_at,version DESC) WHERE cms_stage IS NOT NULL;
CREATE TABLE enab.publication_consent(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),content_id uuid NOT NULL REFERENCES enab.content,
 subject_id uuid NOT NULL REFERENCES enab.account,data_revision integer NOT NULL CHECK(data_revision>0),
 purpose text NOT NULL CHECK(purpose IN('story','impact')),version text NOT NULL,
 expires_at timestamptz NOT NULL,consented_at timestamptz NOT NULL DEFAULT clock_timestamp(),withdrawn_at timestamptz,
 request_key uuid NOT NULL,UNIQUE(subject_id,request_key),CHECK(expires_at>consented_at));
ALTER TABLE enab.publication_consent ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.publication_consent FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE(withdrawn_at) ON enab.publication_consent TO enab_app;
CREATE POLICY publication_consent_read ON enab.publication_consent FOR SELECT TO enab_app USING(subject_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.cms.read') OR enab.has_permission(enab.api_actor(),'admin.impact.read'));
CREATE POLICY publication_consent_insert ON enab.publication_consent FOR INSERT TO enab_app WITH CHECK(subject_id=enab.api_actor() AND EXISTS(SELECT FROM enab.content c WHERE c.id=content_id AND c.cms_subject_id=subject_id AND c.cms_data_revision=data_revision));
CREATE POLICY publication_consent_withdraw ON enab.publication_consent FOR UPDATE TO enab_app USING(subject_id=enab.api_actor()) WITH CHECK(subject_id=enab.api_actor());
CREATE FUNCTION enab.cms_consent_active(p_content uuid,p_revision integer,p_at timestamptz DEFAULT clock_timestamp()) RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
 SELECT EXISTS(SELECT FROM enab.publication_consent pc JOIN enab.content c ON c.id=pc.content_id
 WHERE c.id=p_content AND c.cms_subject_id=pc.subject_id AND pc.data_revision=p_revision AND pc.purpose='story'
 AND pc.withdrawn_at IS NULL AND pc.consented_at<=p_at AND pc.expires_at>p_at);
$$;
REVOKE ALL ON FUNCTION enab.cms_consent_active(uuid,integer,timestamptz) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.cms_consent_active(uuid,integer,timestamptz) TO enab_app;
GRANT SELECT,INSERT,UPDATE ON enab.content TO enab_app;
CREATE TABLE enab.cms_revision_snapshot(content_id uuid NOT NULL REFERENCES enab.content,revision integer NOT NULL,snapshot jsonb NOT NULL,actor_id uuid NOT NULL REFERENCES enab.account,reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(content_id,revision));
ALTER TABLE enab.cms_revision_snapshot ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.cms_revision_snapshot FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.cms_revision_snapshot TO enab_app;
CREATE POLICY cms_snapshot_read ON enab.cms_revision_snapshot FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.cms.read'));
CREATE POLICY cms_snapshot_insert ON enab.cms_revision_snapshot FOR INSERT TO enab_app WITH CHECK(enab.has_permission(enab.api_actor(),'admin.cms.manage') AND actor_id=enab.api_actor());
CREATE TABLE enab.cms_command(actor_id uuid NOT NULL REFERENCES enab.account,request_key uuid NOT NULL,input jsonb NOT NULL,result jsonb NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(actor_id,request_key));
ALTER TABLE enab.cms_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.cms_command FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.cms_command TO enab_app;
CREATE POLICY cms_command_read ON enab.cms_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY cms_command_insert ON enab.cms_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor());
-- No content is seeded, scheduled, published, or consented by this migration.
COMMIT;
