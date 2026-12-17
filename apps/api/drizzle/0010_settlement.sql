CREATE TABLE local_payment_captures (
  event_id uuid PRIMARY KEY,
  order_id uuid NOT NULL UNIQUE REFERENCES seller_orders ON DELETE CASCADE,
  order_reference text NOT NULL,
  provider_reference text NOT NULL UNIQUE,
  amount bigint NOT NULL CHECK (amount > 0),
  currency text NOT NULL CHECK (currency = 'VND'),
  request_id uuid NOT NULL,
  received_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE TABLE local_payment_verification_attempts (
  id uuid PRIMARY KEY,
  order_id uuid NOT NULL REFERENCES seller_orders ON DELETE CASCADE,
  attempt smallint NOT NULL CHECK (attempt BETWEEN 1 AND 3),
  request_id uuid NOT NULL,
  recorded_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  UNIQUE (order_id, attempt)
);
REVOKE ALL ON local_payment_captures, local_payment_verification_attempts FROM PUBLIC;
GRANT SELECT, INSERT ON local_payment_captures, local_payment_verification_attempts TO enab_app;
GRANT UPDATE (payment_status, captured) ON seller_orders TO enab_app;
