CREATE TABLE return_requests(
 id uuid PRIMARY KEY,line_id uuid NOT NULL REFERENCES order_lines, quantity integer NOT NULL CHECK(quantity>0),
 reason text NOT NULL,status text NOT NULL DEFAULT 'submitted' CHECK(status IN('submitted','responded','disputed','approved','rejected')),
 response text,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX returns_line ON return_requests(line_id);
CREATE TABLE return_evidence(
 id uuid PRIMARY KEY,return_id uuid NOT NULL REFERENCES return_requests,actor_id uuid NOT NULL REFERENCES users,
 evidence text NOT NULL,created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refunds(
 id uuid PRIMARY KEY,return_id uuid UNIQUE NOT NULL REFERENCES return_requests,
 amount bigint NOT NULL CHECK(amount>0),status text NOT NULL CHECK(status IN ('pending','paid','failed'))
);
CREATE TABLE conversations(id uuid PRIMARY KEY DEFAULT gen_random_uuid(),order_id uuid UNIQUE NOT NULL REFERENCES seller_orders);
CREATE TABLE messages(
 id uuid PRIMARY KEY,conversation_id uuid NOT NULL REFERENCES conversations,sender_id uuid NOT NULL REFERENCES users,
 body text NOT NULL,sent_at timestamptz NOT NULL DEFAULT clock_timestamp(), read_at timestamptz
);
CREATE INDEX thread_messages ON messages(conversation_id,sent_at);
CREATE TABLE quick_replies(id uuid PRIMARY KEY,store_id uuid NOT NULL REFERENCES stores,title text NOT NULL,body text NOT NULL);
CREATE TABLE notifications(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),user_id uuid NOT NULL REFERENCES users,store_id uuid NOT NULL REFERENCES stores,
 kind text NOT NULL,target uuid NOT NULL,event_key text NOT NULL,created_at timestamptz NOT NULL DEFAULT clock_timestamp(),read_at timestamptz,
 UNIQUE(user_id,event_key)
);
CREATE INDEX notifications_owner ON notifications(user_id,store_id,created_at);
GRANT SELECT,INSERT ON return_requests,return_evidence,refunds,conversations,messages,quick_replies,notifications TO enab_app;
GRANT UPDATE(status,response) ON return_requests TO enab_app;
GRANT UPDATE(status) ON refunds TO enab_app;
GRANT UPDATE(read_at) ON messages,notifications TO enab_app;
CREATE FUNCTION provision_thread() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO conversations(order_id) VALUES(NEW.id);
  INSERT INTO notifications(user_id,store_id,kind,target,event_key)
  SELECT user_id,NEW.store_id,'order',NEW.id,'order:'||NEW.id FROM memberships WHERE store_id=NEW.store_id AND role='owner';
  RETURN NEW;
END $$;
CREATE TRIGGER order_created AFTER INSERT ON seller_orders FOR EACH ROW EXECUTE FUNCTION provision_thread();
INSERT INTO conversations(order_id) SELECT id FROM seller_orders;
CREATE FUNCTION shipment_alert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  INSERT INTO notifications(user_id,store_id,kind,target,event_key)
  SELECT m.user_id,l.store_id,'shipment_failure',l.order_id,'failure:'||NEW.event_id FROM shipments s
    JOIN order_lines l ON l.id=s.line_id JOIN memberships m ON m.store_id=l.store_id
    WHERE s.id=NEW.shipment_id AND m.role='owner';
  RETURN NEW;
END $$;
CREATE TRIGGER delivery_failed AFTER INSERT ON shipment_events FOR EACH ROW WHEN (NEW.event_type='failed') EXECUTE FUNCTION shipment_alert();
