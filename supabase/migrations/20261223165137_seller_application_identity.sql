-- Immutable display codes; UUIDs, revisions, review rules and historical times remain unchanged.
-- The counter is private and transactional, so rollback tests do not consume persisted codes.
SET LOCAL lock_timeout = '5s';
LOCK TABLE enab.application IN ACCESS EXCLUSIVE MODE;
CREATE TABLE enab.application_code_counter (
  period text PRIMARY KEY CHECK (period ~ '^[0-9]{4}(0[1-9]|1[0-2])$'),
  last_value integer NOT NULL CHECK (last_value BETWEEN 1 AND 999999)
);
ALTER TABLE enab.application_code_counter ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON enab.application_code_counter FROM PUBLIC, anon, authenticated, enab_app;
ALTER TABLE enab.application ADD COLUMN code text;
-- Only the timestamp-maintenance trigger is paused under this transaction's write lock.
-- Business/review guards stay enabled; timestamps are not rewritten by the backfill.
ALTER TABLE enab.application DISABLE TRIGGER touch_update;
WITH numbered AS (
  SELECT id, to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYYMM') AS period,
    row_number() OVER (PARTITION BY to_char(created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYYMM') ORDER BY created_at,id) AS position
  FROM enab.application
)
UPDATE enab.application a SET code='SEL-'||n.period||'-'||lpad(n.position::text,6,'0') FROM numbered n WHERE n.id=a.id;
ALTER TABLE enab.application ENABLE TRIGGER touch_update;
INSERT INTO enab.application_code_counter(period,last_value)
SELECT substring(code FROM 5 FOR 6),max(right(code,6)::integer) FROM enab.application GROUP BY 1;
ALTER TABLE enab.application ALTER COLUMN code SET NOT NULL;
ALTER TABLE enab.application ADD CONSTRAINT application_code_format CHECK (code ~ '^SEL-[0-9]{4}(0[1-9]|1[0-2])-[0-9]{6}$' AND right(code,6)<>'000000');
ALTER TABLE enab.application ADD CONSTRAINT application_code_unique UNIQUE (code);
CREATE FUNCTION enab.assign_application_code() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = pg_catalog, enab AS $$
DECLARE period_key text; next_number integer;
BEGIN
  IF TG_OP='UPDATE' THEN
    IF NEW.code IS DISTINCT FROM OLD.code OR NEW.created_at IS DISTINCT FROM OLD.created_at OR NEW.id IS DISTINCT FROM OLD.id THEN
      RAISE EXCEPTION 'Mã, UUID và ngày tạo hồ sơ không được thay đổi' USING ERRCODE='23514';
    END IF;
    RETURN NEW;
  END IF;
  IF NEW.code IS NOT NULL THEN
    RAISE EXCEPTION 'Mã hồ sơ do hệ thống cấp' USING ERRCODE='23514';
  END IF;
  period_key:=to_char(NEW.created_at AT TIME ZONE 'Asia/Ho_Chi_Minh','YYYYMM');
  INSERT INTO enab.application_code_counter AS counter(period,last_value) VALUES(period_key,1)
  ON CONFLICT(period) DO UPDATE SET last_value=counter.last_value+1 RETURNING last_value INTO next_number;
  NEW.code:='SEL-'||period_key||'-'||lpad(next_number::text,6,'0');
  RETURN NEW;
END $$;
REVOKE ALL ON FUNCTION enab.assign_application_code() FROM PUBLIC, anon, authenticated, enab_app;
CREATE TRIGGER application_code_guard BEFORE INSERT OR UPDATE ON enab.application
FOR EACH ROW EXECUTE FUNCTION enab.assign_application_code();
COMMENT ON COLUMN enab.application.code IS 'Stable seller application display code; never an authorization credential. APIs continue to authorize UUID routes.';
