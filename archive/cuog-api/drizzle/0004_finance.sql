CREATE TABLE settlements (
 id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,start_at timestamptz NOT NULL,end_at timestamptz NOT NULL,
 CHECK(start_at<end_at),currency text NOT NULL DEFAULT 'VND' CHECK(currency='VND'),
 status text NOT NULL DEFAULT 'open' CHECK(status IN('open','matched','held','paid')),hold_reason text,created_at timestamptz DEFAULT now() NOT NULL,
 UNIQUE(store_id,start_at,end_at)
);
CREATE TABLE ledger (
 id uuid PRIMARY KEY,settlement_id uuid NOT NULL REFERENCES settlements,order_id uuid REFERENCES seller_orders,
 kind text NOT NULL CHECK(kind IN('sale','fee','deduction','refund','adjustment')), amount bigint NOT NULL,
 reason text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
 CHECK((kind='sale' AND amount>0) OR (kind IN ('fee','deduction','refund') AND amount<0) OR (kind='adjustment' AND amount<>0))
);
CREATE INDEX ledger_period ON ledger(settlement_id,created_at);
CREATE TABLE cases (
 id uuid PRIMARY KEY,line_id uuid NOT NULL REFERENCES ledger,actor_id uuid NOT NULL REFERENCES users,
 description text NOT NULL,evidence text NOT NULL,status text DEFAULT 'open' NOT NULL CHECK(status IN ('open','approved','rejected')),
 resolved_by uuid REFERENCES users,reason text,created_at timestamptz DEFAULT now() NOT NULL
);
CREATE UNIQUE INDEX one_open_case ON cases(line_id) WHERE status='open';
CREATE TABLE payouts(
 id uuid PRIMARY KEY, settlement_id uuid UNIQUE NOT NULL REFERENCES settlements,amount bigint NOT NULL CHECK(amount>0),
 provider_ref text UNIQUE NOT NULL,destination_last4 text NOT NULL CHECK(destination_last4 ~ '^[0-9]{4}$'),
 status text NOT NULL DEFAULT 'processing' CHECK(status IN ('processing','unknown','paid')),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp(),completed_at timestamptz
);
GRANT SELECT,INSERT ON settlements,ledger,cases,payouts TO enab_app;
GRANT UPDATE(status,hold_reason) ON settlements TO enab_app;
GRANT UPDATE(status,resolved_by,reason) ON cases TO enab_app;
GRANT UPDATE(status,completed_at) ON payouts TO enab_app;
CREATE UNIQUE INDEX single_sale ON ledger(order_id) WHERE kind='sale';
CREATE VIEW settlement_totals AS
SELECT s.*,coalesce(sum(l.amount) filter(where kind='sale'),0) gross,
-coalesce(sum(l.amount) filter(where kind='fee'),0) fees,
-coalesce(sum(l.amount) filter(where kind='deduction'),0) deductions,
-coalesce(sum(l.amount) filter(where kind='refund'),0) refunds,
coalesce(sum(l.amount) filter(where kind='adjustment'),0) adjustments,
coalesce(sum(l.amount),0) net,max(l.created_at) last_entry
FROM settlements s LEFT JOIN ledger l ON l.settlement_id=s.id GROUP BY s.id;
GRANT SELECT ON settlement_totals TO enab_app;
