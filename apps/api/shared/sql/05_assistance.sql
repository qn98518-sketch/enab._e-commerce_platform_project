-- SEL-09.03. The local operations team publishes immutable service offers.
CREATE TABLE cuog.assistance_slot (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  partner text NOT NULL CHECK (length(btrim(partner)) BETWEEN 1 AND 120),
  service text NOT NULL CHECK (service IN ('listing','packing')),
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL CHECK (ends_at > starts_at),
  fee_vnd bigint NOT NULL CHECK (fee_vnd BETWEEN 0 AND 1000000000000),
  capacity integer NOT NULL CHECK (capacity BETWEEN 1 AND 10000),
  reserved integer NOT NULL DEFAULT 0 CHECK (reserved BETWEEN 0 AND capacity),
  created_by uuid NOT NULL REFERENCES enab.account,
  UNIQUE (partner, service, starts_at)
);
CREATE INDEX assistance_schedule ON cuog.assistance_slot (starts_at,id);

CREATE TABLE cuog.assistance_request (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shop_id uuid NOT NULL REFERENCES enab.shop,
  requester_id uuid NOT NULL REFERENCES enab.account,
  slot_id uuid NOT NULL REFERENCES cuog.assistance_slot,
  request_key uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  cancelled_at timestamptz,
  UNIQUE (shop_id, request_key)
);
CREATE UNIQUE INDEX one_active_assistance_request
  ON cuog.assistance_request (shop_id, slot_id) WHERE cancelled_at IS NULL;
CREATE INDEX assistance_history ON cuog.assistance_request (shop_id, created_at DESC, id);
GRANT SELECT, INSERT ON cuog.assistance_slot, cuog.assistance_request TO enab_app;
GRANT UPDATE(reserved) ON cuog.assistance_slot TO enab_app;
GRANT UPDATE(cancelled_at) ON cuog.assistance_request TO enab_app;
INSERT INTO enab.schema_version(version) VALUES ('2.1-cuog.2');
