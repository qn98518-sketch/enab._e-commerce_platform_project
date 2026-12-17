CREATE TABLE local_operators (
  user_id uuid REFERENCES users PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('carrier','finance','operations'))
);
CREATE TABLE skus (
  id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores, product_id text NOT NULL,
  name text NOT NULL, stock integer NOT NULL CHECK(stock>=0), UNIQUE(store_id,id)
);
CREATE TABLE seller_orders (
  id uuid PRIMARY KEY, store_id uuid NOT NULL REFERENCES stores, buyer_id uuid NOT NULL REFERENCES users,
  reference text UNIQUE NOT NULL, recipient text NOT NULL, delivery_address text NOT NULL,
  placed_at timestamptz NOT NULL DEFAULT now(), due_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','confirmed','preparing','handed_over','in_transit','delivered','completed','cancelled','failed','returned')),
  cancellation_reason text, payment_status text NOT NULL, captured bigint NOT NULL CHECK(captured>=0),
  UNIQUE(store_id,id)
);
CREATE INDEX orders_store_time ON seller_orders(store_id,placed_at DESC);
CREATE TABLE order_lines (
  id uuid PRIMARY KEY,store_id uuid NOT NULL,order_id uuid NOT NULL,sku_id uuid NOT NULL,
  quantity integer NOT NULL CHECK(quantity>0), unit_price bigint NOT NULL CHECK(unit_price>=0),
  FOREIGN KEY(store_id,order_id) REFERENCES seller_orders(store_id,id),
  FOREIGN KEY(store_id,sku_id) REFERENCES skus(store_id,id)
);
CREATE INDEX order_lines_order ON order_lines(order_id);
CREATE TABLE shipments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), line_id uuid UNIQUE NOT NULL REFERENCES order_lines,
  tracking text UNIQUE NOT NULL, status text NOT NULL DEFAULT 'packed' CHECK(status IN ('packed','handed_over','in_transit','delivered','failed','returned')),
  last_event timestamptz, failure_reason text, pickup_at timestamptz, pickup_ref text, restocked_at timestamptz
);
CREATE TABLE handovers (
  shipment_id uuid PRIMARY KEY REFERENCES shipments, received_by text NOT NULL, receipt text NOT NULL UNIQUE,
  handed_at timestamptz DEFAULT clock_timestamp() NOT NULL
);
CREATE TABLE shipment_events (
  event_id uuid PRIMARY KEY, shipment_id uuid NOT NULL REFERENCES shipments, event_type text NOT NULL,
  event_time timestamptz NOT NULL, received_at timestamptz DEFAULT clock_timestamp() NOT NULL,
  operator_id uuid NOT NULL REFERENCES users, reason text
);
CREATE INDEX package_events ON shipment_events(shipment_id,event_time);
GRANT SELECT ON local_operators, skus, seller_orders, order_lines TO enab_app;
GRANT UPDATE(status) ON seller_orders TO enab_app;
GRANT UPDATE(stock) ON skus TO enab_app;
GRANT SELECT,INSERT ON shipments,handovers,shipment_events TO enab_app;
GRANT UPDATE(status,last_event,failure_reason,pickup_at,pickup_ref,restocked_at) ON shipments TO enab_app;
