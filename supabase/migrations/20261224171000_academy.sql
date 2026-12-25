-- Academy aggregate storage. No courses, students, scores or permissions are seeded.
BEGIN;
CREATE TABLE enab.academy_resource(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 kind text NOT NULL CHECK(kind IN('instructors','courses','units','workshops')),
 title text NOT NULL CHECK(length(btrim(title)) BETWEEN 1 AND 200),
 status text NOT NULL DEFAULT 'draft' CHECK(status IN('draft','submitted','needs_info','approved','rejected','published','hidden')),
 data jsonb NOT NULL CHECK(jsonb_typeof(data)='object'),
 course_id uuid REFERENCES enab.academy_resource,
 parent_id uuid REFERENCES enab.academy_resource,
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 created_by uuid NOT NULL REFERENCES enab.account,
 updated_by uuid NOT NULL DEFAULT enab.api_actor() REFERENCES enab.account,
 submitted_by uuid REFERENCES enab.account,
 reviewed_by uuid REFERENCES enab.account,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK(reviewed_by IS NULL OR (reviewed_by<>created_by AND reviewed_by<>updated_by AND reviewed_by IS DISTINCT FROM submitted_by))
);
CREATE INDEX academy_resource_queue ON enab.academy_resource(kind,status,updated_at DESC,id);
CREATE INDEX academy_resource_course ON enab.academy_resource(course_id,kind,status);
CREATE TABLE enab.academy_resource_version(
 resource_id uuid NOT NULL REFERENCES enab.academy_resource,
 revision integer NOT NULL,
 snapshot jsonb NOT NULL,
 actor_id uuid NOT NULL REFERENCES enab.account,
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(resource_id,revision)
);
CREATE TABLE enab.academy_enrollment(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 account_id uuid NOT NULL REFERENCES enab.account,
 course_id uuid NOT NULL REFERENCES enab.academy_resource,
 required_units jsonb NOT NULL CHECK(jsonb_typeof(required_units)='array'),
 passing_score integer NOT NULL CHECK(passing_score BETWEEN 0 AND 100),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(account_id,course_id)
);
CREATE TABLE enab.academy_learning_event(
 enrollment_id uuid NOT NULL REFERENCES enab.academy_enrollment,
 unit_id uuid NOT NULL REFERENCES enab.academy_resource,
 completed_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(enrollment_id,unit_id)
);
CREATE TABLE enab.academy_submission(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 enrollment_id uuid NOT NULL REFERENCES enab.academy_enrollment,
 unit_id uuid NOT NULL REFERENCES enab.academy_resource,
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 10000),
 status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','graded')),
 revision integer NOT NULL DEFAULT 0,
 score integer CHECK(score BETWEEN 0 AND 100),
 feedback text,
 reviewed_by uuid REFERENCES enab.account,
 reviewed_at timestamptz,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(enrollment_id,unit_id)
);
CREATE TABLE enab.academy_registration(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 workshop_id uuid NOT NULL REFERENCES enab.academy_resource,
 account_id uuid NOT NULL REFERENCES enab.account,
 status text NOT NULL CHECK(status IN('confirmed','waitlisted','cancelled','attended')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 UNIQUE(workshop_id,account_id)
);
CREATE INDEX academy_registration_seats ON enab.academy_registration(workshop_id,status);
CREATE TABLE enab.academy_certificate(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 enrollment_id uuid NOT NULL UNIQUE REFERENCES enab.academy_enrollment,
 status text NOT NULL DEFAULT 'issued' CHECK(status IN('issued','revoked')),
 issued_by uuid NOT NULL REFERENCES enab.account,
 snapshot jsonb NOT NULL,
 reason text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 revoked_by uuid REFERENCES enab.account,
 revoked_at timestamptz
);
CREATE TABLE enab.academy_feedback(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 enrollment_id uuid NOT NULL UNIQUE REFERENCES enab.academy_enrollment,
 score integer NOT NULL CHECK(score BETWEEN 1 AND 5),
 body text NOT NULL CHECK(length(btrim(body)) BETWEEN 1 AND 4000),
 status text NOT NULL DEFAULT 'new' CHECK(status IN('new','processing','resolved','hidden')),
 response text,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE enab.academy_command(
 actor_id uuid NOT NULL REFERENCES enab.account,
 request_key uuid NOT NULL,
 input jsonb NOT NULL,
 result jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 PRIMARY KEY(actor_id,request_key)
);
-- Explicit statements keep security review and Dashboard RLS detection unambiguous.
ALTER TABLE enab.academy_resource ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_resource FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_resource_version ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_resource_version FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_enrollment ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_enrollment FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_learning_event ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_learning_event FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_submission ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_submission FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_registration ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_registration FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_certificate ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_certificate FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_feedback ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_feedback FROM PUBLIC,anon,authenticated;
ALTER TABLE enab.academy_command ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_command FROM PUBLIC,anon,authenticated;
-- Trusted API only. Every request also authorizes in the service, using the server-bound actor.
GRANT SELECT,INSERT,UPDATE ON enab.academy_resource,enab.academy_submission,enab.academy_registration,enab.academy_certificate,enab.academy_feedback TO enab_app;
GRANT SELECT,INSERT ON enab.academy_resource_version,enab.academy_enrollment,enab.academy_learning_event,enab.academy_command TO enab_app;
CREATE POLICY academy_resource_read ON enab.academy_resource FOR SELECT TO enab_app USING(status='published' OR enab.has_permission(enab.api_actor(),'admin.academy.read'));
CREATE POLICY academy_resource_insert ON enab.academy_resource FOR INSERT TO enab_app WITH CHECK(enab.has_permission(enab.api_actor(),'admin.academy.manage') AND created_by=enab.api_actor() AND status='draft');
CREATE POLICY academy_resource_update ON enab.academy_resource FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.manage'));
CREATE POLICY academy_version_read ON enab.academy_resource_version FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.read'));
CREATE POLICY academy_version_insert ON enab.academy_resource_version FOR INSERT TO enab_app WITH CHECK(enab.has_permission(enab.api_actor(),'admin.academy.manage') AND actor_id=enab.api_actor());
CREATE POLICY academy_enroll_read ON enab.academy_enrollment FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.academy.read'));
CREATE POLICY academy_enroll_insert ON enab.academy_enrollment FOR INSERT TO enab_app WITH CHECK(account_id=enab.api_actor());
CREATE POLICY academy_event_read ON enab.academy_learning_event FOR SELECT TO enab_app USING(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id));
CREATE POLICY academy_event_insert ON enab.academy_learning_event FOR INSERT TO enab_app WITH CHECK(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()));
CREATE POLICY academy_submission_read ON enab.academy_submission FOR SELECT TO enab_app USING(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id));
CREATE POLICY academy_submission_insert ON enab.academy_submission FOR INSERT TO enab_app WITH CHECK(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()));
CREATE POLICY academy_submission_update ON enab.academy_submission FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.manage'));
CREATE POLICY academy_registration_read ON enab.academy_registration FOR SELECT TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.academy.read'));
CREATE POLICY academy_registration_insert ON enab.academy_registration FOR INSERT TO enab_app WITH CHECK(account_id=enab.api_actor());
CREATE POLICY academy_registration_update ON enab.academy_registration FOR UPDATE TO enab_app USING(account_id=enab.api_actor() OR enab.has_permission(enab.api_actor(),'admin.academy.manage'));
CREATE POLICY academy_certificate_read ON enab.academy_certificate FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.read') OR EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()));
CREATE POLICY academy_certificate_write ON enab.academy_certificate FOR ALL TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.manage')) WITH CHECK(enab.has_permission(enab.api_actor(),'admin.academy.manage'));
CREATE POLICY academy_feedback_read ON enab.academy_feedback FOR SELECT TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.read') OR status<>'hidden' OR EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()));
CREATE POLICY academy_feedback_insert ON enab.academy_feedback FOR INSERT TO enab_app WITH CHECK(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()));
CREATE POLICY academy_feedback_update ON enab.academy_feedback FOR UPDATE TO enab_app USING(enab.has_permission(enab.api_actor(),'admin.academy.manage'));
CREATE POLICY academy_command_read ON enab.academy_command FOR SELECT TO enab_app USING(actor_id=enab.api_actor());
CREATE POLICY academy_command_insert ON enab.academy_command FOR INSERT TO enab_app WITH CHECK(actor_id=enab.api_actor());
-- Aggregate capacity without exposing other learners or counting only the caller's RLS rows.
CREATE FUNCTION enab.academy_confirmed_seats(p_workshop uuid) RETURNS integer
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path=pg_catalog,enab AS $$
BEGIN
 IF NOT EXISTS(SELECT FROM enab.account a WHERE a.id=enab.api_actor() AND a.status='active' AND a.closed_at IS NULL)
 OR NOT EXISTS(SELECT FROM enab.academy_resource r WHERE r.id=p_workshop AND r.kind='workshops'
   AND (r.status='published' OR enab.has_permission(enab.api_actor(),'admin.academy.manage')))
 THEN RAISE EXCEPTION 'Workshop not available' USING ERRCODE='42501'; END IF;
 RETURN (SELECT count(*)::integer FROM enab.academy_registration WHERE workshop_id=p_workshop AND status IN('confirmed','attended'));
END$$;
REVOKE ALL ON FUNCTION enab.academy_confirmed_seats(uuid) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.academy_confirmed_seats(uuid) TO enab_app;
COMMIT;
