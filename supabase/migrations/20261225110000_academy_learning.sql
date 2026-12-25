-- Academy learner notes/resume and private quiz keys. No courses or user grants seeded.
BEGIN;
CREATE UNIQUE INDEX academy_resource_source_ref ON enab.academy_resource((data->>'sourceRef')) WHERE data ? 'sourceRef';
CREATE TABLE enab.academy_learning_state(
 enrollment_id uuid NOT NULL REFERENCES enab.academy_enrollment,
 unit_id uuid NOT NULL REFERENCES enab.academy_resource,
 note text NOT NULL DEFAULT '' CHECK(length(note)<=10000),
 position_seconds double precision NOT NULL DEFAULT 0 CHECK(position_seconds>=0 AND position_seconds<=86400 AND position_seconds<>'NaN'::double precision),
 revision integer NOT NULL DEFAULT 0 CHECK(revision>=0),
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(enrollment_id,unit_id)
);
ALTER TABLE enab.academy_learning_state ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_learning_state FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON enab.academy_learning_state TO enab_app;
CREATE POLICY academy_learning_state_own ON enab.academy_learning_state FOR ALL TO enab_app
USING(EXISTS(SELECT FROM enab.academy_enrollment e WHERE e.id=enrollment_id AND e.account_id=enab.api_actor()))
WITH CHECK(EXISTS(SELECT FROM enab.academy_enrollment e JOIN enab.academy_resource u ON u.course_id=e.course_id WHERE e.id=enrollment_id AND e.account_id=enab.api_actor() AND u.id=unit_id AND u.kind='units'));
CREATE TABLE enab.academy_quiz_key(
 unit_id uuid NOT NULL REFERENCES enab.academy_resource,
 content_revision integer NOT NULL CHECK(content_revision>=0),
 questions jsonb NOT NULL CHECK(jsonb_typeof(questions)='array' AND jsonb_array_length(questions) BETWEEN 1 AND 30),
 answers jsonb NOT NULL CHECK(jsonb_typeof(answers)='object'),
 updated_by uuid NOT NULL REFERENCES enab.account,
 updated_at timestamptz NOT NULL DEFAULT clock_timestamp(),PRIMARY KEY(unit_id,content_revision)
);
ALTER TABLE enab.academy_quiz_key ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.academy_quiz_key FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT ON enab.academy_quiz_key TO enab_app;
CREATE POLICY academy_quiz_key_admin ON enab.academy_quiz_key FOR ALL TO enab_app
USING(enab.has_permission(enab.api_actor(),'admin.academy.manage'))
WITH CHECK(enab.has_permission(enab.api_actor(),'admin.academy.manage') AND updated_by=enab.api_actor());
CREATE FUNCTION enab.academy_grade_quiz(p_enrollment uuid,p_unit uuid,p_revision integer,p_answers jsonb)
RETURNS TABLE(id uuid,status text,score integer,feedback text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog,enab AS $grade$
DECLARE actor uuid:=enab.api_actor();u enab.academy_resource;e enab.academy_enrollment;k enab.academy_quiz_key;q jsonb;a jsonb;correct integer:=0;total integer;grade integer;existing enab.academy_submission;
BEGIN
 IF actor IS NULL OR NOT EXISTS(SELECT FROM enab.account WHERE enab.account.id=actor AND enab.account.status='active' AND closed_at IS NULL) THEN RAISE EXCEPTION 'Active learner required' USING ERRCODE='42501';END IF;
 PERFORM pg_advisory_xact_lock(hashtextextended('academy-enrollment:'||p_enrollment::text,0));
 SELECT * INTO e FROM enab.academy_enrollment WHERE enab.academy_enrollment.id=p_enrollment AND account_id=actor;
 IF NOT FOUND THEN RAISE EXCEPTION 'Enrollment not found' USING ERRCODE='P0002';END IF;
 PERFORM pg_advisory_xact_lock_shared(hashtextextended('academy-resource:'||e.course_id::text,0));
 PERFORM pg_advisory_xact_lock_shared(hashtextextended('academy-resource:'||p_unit::text,0));
 SELECT * INTO u FROM enab.academy_resource WHERE enab.academy_resource.id=p_unit AND course_id=e.course_id AND kind='units' AND enab.academy_resource.status='published' AND reviewed_by IS NOT NULL AND data->>'kind' IN('exercise','question');
 IF NOT FOUND OR u.revision<>p_revision OR NOT EXISTS(SELECT FROM enab.academy_resource WHERE enab.academy_resource.id=e.course_id AND enab.academy_resource.status='published') THEN RAISE EXCEPTION 'Lesson revision changed' USING ERRCODE='P0001';END IF;
 SELECT * INTO k FROM enab.academy_quiz_key WHERE unit_id=p_unit AND content_revision=(u.data->>'quizVersion')::integer;
 IF NOT FOUND OR k.questions IS DISTINCT FROM u.data->'questions' OR jsonb_typeof(p_answers)<>'object' THEN RAISE EXCEPTION 'Quiz unavailable' USING ERRCODE='22023';END IF;
 total:=jsonb_array_length(k.questions);
 IF (SELECT count(*) FROM jsonb_object_keys(p_answers))<>total THEN RAISE EXCEPTION 'Answer every question' USING ERRCODE='22023';END IF;
 FOR q IN SELECT value FROM jsonb_array_elements(k.questions) LOOP
  a:=p_answers->(q->>'id');
  IF a IS NULL OR jsonb_typeof(a)<>'number' OR a::text !~ '^[0-9]+$' OR a::text::numeric>=jsonb_array_length(q->'options') THEN RAISE EXCEPTION 'Invalid answer' USING ERRCODE='22023';END IF;
  IF a=k.answers->(q->>'id') THEN correct:=correct+1;END IF;
 END LOOP;
 SELECT * INTO existing FROM enab.academy_submission WHERE enrollment_id=e.id AND unit_id=u.id;
 IF FOUND THEN
  IF existing.body IS DISTINCT FROM p_answers::text THEN RAISE EXCEPTION 'Submission already recorded' USING ERRCODE='P0001';END IF;
  RETURN QUERY SELECT existing.id,existing.status,existing.score,existing.feedback;RETURN;
 END IF;
 grade:=floor(100.0*correct/total)::integer;
 RETURN QUERY INSERT INTO enab.academy_submission(enrollment_id,unit_id,body,status,score,feedback,reviewed_at)
 VALUES(e.id,u.id,p_answers::text,'graded',grade,'Kết quả được chấm theo đáp án đã xét duyệt.',clock_timestamp())
 RETURNING enab.academy_submission.id,enab.academy_submission.status,enab.academy_submission.score,enab.academy_submission.feedback;
END $grade$;
REVOKE ALL ON FUNCTION enab.academy_grade_quiz(uuid,uuid,integer,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION enab.academy_grade_quiz(uuid,uuid,integer,jsonb) TO enab_app;
COMMIT;
