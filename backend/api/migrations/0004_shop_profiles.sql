CREATE TABLE IF NOT EXISTS shop_profiles (
  seller_id text PRIMARY KEY,
  draft jsonb NOT NULL,
  revision integer NOT NULL DEFAULT 1,
  published jsonb NOT NULL,
  pending jsonb,
  pending_revision integer,
  decision_reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
INSERT INTO shop_profiles (seller_id,draft,published)
VALUES ('demo-seller',
  '{"name":"Nhà Mây","introduction":"Gian hàng mẫu của enab.","contact":"","shippingPolicy":"","returnPolicy":"","logo":"","banner":""}',
  '{"name":"Nhà Mây","introduction":"Gian hàng mẫu của enab.","contact":"","shippingPolicy":"","returnPolicy":"","logo":"","banner":""}')
ON CONFLICT (seller_id) DO NOTHING;
